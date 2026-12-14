import "server-only";
import { Prisma } from "@/generated/prisma/client";
import type { Order, OrderStatus } from "@/generated/prisma/client";
import { db, type Tx } from "@/lib/db";
import { AppError, conflict, forbidden, notFound } from "@/lib/errors";
import { env } from "@/lib/env";
import { logger } from "@/lib/logger";
import { addMinutes } from "@/lib/time";
import type { SessionUser } from "@/modules/auth/session";
import { repriceCart, type CartIssue, type PricedLine } from "@/modules/cart/cart.service";
import type { CartLineInput } from "@/modules/cart/schemas";
import { getDefaultOutlet, type Outlet } from "@/modules/catalog/catalog.service";
import { parsePaymentSettings, paymentOptionsFor, type PaymentOptions } from "@/modules/catalog/outlet-settings";
import { quoteDelivery, type DeliveryQuote } from "@/modules/delivery/geo";
import { parseHours, storeState, type StoreState } from "@/modules/delivery/hours";
import { isValidSlot } from "@/modules/delivery/slots";
import { notifyCustomer, notifyOwner, type NotifyOrder, type OrderNotice } from "@/modules/messaging/notify";
import { createSnapTransaction, expireTransaction, getTransactionStatus, classifyStatus, isMidtransConfigured, type SnapItem } from "@/modules/payment/midtrans";
import { calculatePricing, type PricingResult } from "@/modules/pricing/calculate-pricing";
import { lockAndEvaluate, previewVoucher, releaseVoucherForOrder } from "@/modules/voucher/voucher.service";
import { evaluateVoucher, normalizeVoucherCode } from "@/modules/voucher/voucher-rules";
import { orderCode, trackingToken } from "./code";
import type { CheckoutInput } from "./schemas";
import { assertTransition, CUSTOMER_CANCELLABLE, STATUS_TIMESTAMP, TransitionError, type Actor } from "./state-machine";

// ---------------------------------------------------------------------------
// Quote (cart + checkout preview)
// ---------------------------------------------------------------------------

export type QuoteResult = {
  lines: PricedLine[];
  issues: CartIssue[];
  pricing: PricingResult;
  store: StoreState;
  delivery: DeliveryQuote | null;
  minOrderDelivery: number;
  payment: PaymentOptions;
  voucher: { code: string; ok: boolean; message: string | null; discount: number } | null;
  /** how much an app-only promo would save on this cart; 0 hides the banner (FR-12) */
  appSavings: number;
};

type QuoteArgs = {
  lines: CartLineInput[];
  type: "PICKUP" | "DELIVERY";
  address?: { lat: number; lng: number } | null;
  voucherCode?: string | null;
  paymentMethod?: "ONLINE" | "PAY_AT_PLACE";
  phone: string | null;
  now?: Date;
};

export async function quote(args: QuoteArgs, outlet?: Outlet): Promise<QuoteResult> {
  const now = args.now ?? new Date();
  const o = outlet ?? (await getDefaultOutlet());
  const { lines, issues } = await repriceCart(o.id, args.lines);
  const pricingLines = lines.map((l) => ({ itemId: l.itemId, categoryId: l.categoryId, unitPrice: l.unitPrice, qty: l.qty }));

  const delivery = args.type === "DELIVERY" && args.address ? quoteDelivery(o, args.address) : null;
  const deliveryFee = delivery?.ok ? delivery.fee : 0;

  let voucher: QuoteResult["voucher"] = null;
  let pricingVoucher = null;
  if (args.voucherCode) {
    const r = await previewVoucher({
      code: args.voucherCode,
      outletId: o.id,
      channel: "WEB",
      orderType: args.type,
      paymentMethod: args.paymentMethod,
      lines: pricingLines,
      phone: args.phone,
      now,
    });
    voucher = { code: normalizeVoucherCode(args.voucherCode), ok: r.ok, message: r.ok ? null : r.message, discount: r.ok ? r.discount : 0 };
    if (r.ok) pricingVoucher = r.pricingVoucher;
  }

  const pricing = calculatePricing({
    lines: pricingLines,
    voucher: pricingVoucher,
    taxPercent: o.taxPercent,
    serviceFee: o.serviceFee,
    deliveryFee,
    deliverySubsidyMax: 0, // delivery subsidy is an app-only benefit
  });

  return {
    lines,
    issues,
    pricing,
    store: storeState(o, now),
    delivery,
    minOrderDelivery: o.minOrderDelivery,
    payment: paymentOptionsFor(parsePaymentSettings(o.paymentSettings), args.type, isMidtransConfigured()),
    voucher,
    appSavings: await appOnlySavings(o.id, args.type, pricingLines, now),
  };
}

async function appOnlySavings(outletId: string, type: "PICKUP" | "DELIVERY", lines: { itemId: string; categoryId: string; unitPrice: number; qty: number }[], now: Date) {
  if (lines.length === 0) return 0;
  const vouchers = await db.voucher.findMany({
    where: { appOnly: true, isActive: true, startsAt: { lte: now }, endsAt: { gt: now }, OR: [{ outletId: null }, { outletId }] },
    take: 20,
  });
  let best = 0;
  for (const v of vouchers) {
    const r = evaluateVoucher(v, { now, channel: "APP", outletId, orderType: type, lines, usage: { totalUsed: 0, userUsed: 0, spentToday: 0, spentThisMonth: 0 } });
    if (r.ok) best = Math.max(best, r.discount);
  }
  return best;
}

// ---------------------------------------------------------------------------
// Create order
// ---------------------------------------------------------------------------

export type CheckoutContext = {
  user: SessionUser | null;
  /** phone verified by OTP in this browser (guest checkout) */
  guestPhone: string | null;
  userAgent?: string | null;
  now?: Date;
};

export type CheckoutResult = { code: string; trackingToken: string; payUrl: string | null };

export async function createOrder(input: CheckoutInput, ctx: CheckoutContext): Promise<CheckoutResult> {
  const now = ctx.now ?? new Date();

  const existing = await db.order.findUnique({ where: { idempotencyKey: input.idempotencyKey }, include: { payments: { orderBy: { createdAt: "desc" }, take: 1 } } });
  if (existing) return resultFor(existing, existing.payments[0]?.redirectUrl ?? null);

  // Who is ordering
  let contactName: string;
  let contactPhone: string;
  if (ctx.user && ctx.user.role === "CUSTOMER") {
    if (!ctx.user.phone) throw new AppError("Akun ini belum punya nomor HP terverifikasi.", 422, "PHONE_REQUIRED");
    contactName = ctx.user.name;
    contactPhone = ctx.user.phone;
  } else if (ctx.user) {
    throw forbidden("Akun staf tidak bisa membuat pesanan pelanggan.");
  } else {
    if (!ctx.guestPhone) throw new AppError("Verifikasi nomor HP dengan kode OTP dulu.", 401, "PHONE_NOT_VERIFIED");
    if (!input.guestName || input.guestName.length < 2) throw new AppError("Tulis nama pemesan.", 422, "NAME_REQUIRED");
    contactName = input.guestName;
    contactPhone = ctx.guestPhone;
  }

  const outlet = await getDefaultOutlet();
  const q = await quote(
    {
      lines: input.lines,
      type: input.type,
      address: input.address ?? null,
      voucherCode: null,
      paymentMethod: input.paymentMethod,
      phone: contactPhone,
      now,
    },
    outlet,
  );

  // Store & delivery availability (rule 7)
  if (!q.store.open) throw new AppError(q.store.message ?? "Sarifa sedang tutup.", 409, "STORE_CLOSED");
  if (input.type === "DELIVERY" && !q.store.deliveryOpen) throw new AppError(q.store.message ?? "Delivery sedang tutup.", 409, "DELIVERY_CLOSED");

  // Cart changes must be shown before paying (FR-08)
  if (q.issues.length > 0) throw new AppError("Ada perubahan di keranjang. Periksa lagi sebelum membayar.", 409, "CART_CHANGED", q.issues);
  if (q.lines.length === 0) throw new AppError("Keranjang masih kosong.", 422, "CART_EMPTY");

  // Payment method availability (FR-17)
  if (input.paymentMethod === "PAY_AT_PLACE" && !q.payment.payAtPlace) {
    throw new AppError(input.type === "PICKUP" ? "Bayar di tempat tidak tersedia untuk pickup." : "Bayar di tempat tidak tersedia untuk delivery.", 422, "PAY_AT_PLACE_DISABLED");
  }
  if (input.paymentMethod === "ONLINE" && (!input.onlineChannel || !q.payment.online[input.onlineChannel])) {
    throw new AppError(q.payment.onlineNotice ?? "Metode pembayaran ini sedang tidak tersedia.", 422, "ONLINE_DISABLED");
  }

  // Delivery area & minimum
  if (input.type === "DELIVERY") {
    if (!q.delivery) throw new AppError("Pilih lokasi antar di peta.", 422, "ADDRESS_REQUIRED");
    if (!q.delivery.ok) throw new AppError(q.delivery.message, 422, "OUT_OF_RANGE");
    if (q.pricing.subtotal < outlet.minOrderDelivery) throw new AppError(`Minimum belanja delivery ${formatIdr(outlet.minOrderDelivery)}.`, 422, "MIN_ORDER");
  }

  // Scheduled pickup slot
  let scheduledAt: Date | null = null;
  if (input.type === "PICKUP" && input.scheduledAt) {
    scheduledAt = new Date(input.scheduledAt);
    const ok = isValidSlot(scheduledAt, {
      now,
      intervalMinutes: outlet.slotIntervalMinutes,
      leadMinutes: outlet.prepMinutes,
      horizonHours: 24,
      hours: parseHours(outlet.operatingHours),
    });
    if (!ok) throw new AppError("Jadwal ambil tidak tersedia. Pilih jadwal lain.", 422, "SLOT_INVALID");
  }

  const pricingLines = q.lines.map((l) => ({ itemId: l.itemId, categoryId: l.categoryId, unitPrice: l.unitPrice, qty: l.qty }));
  const isOnline = input.paymentMethod === "ONLINE";
  const paymentMinutes = input.onlineChannel === "VA" ? outlet.vaTimeoutMinutes : outlet.paymentTimeoutMinutes;

  let order: Order;
  try {
    order = await db.$transaction(async (tx) => {
      let voucherRow: { id: string; code: string } | null = null;
      let pricingVoucher = null;
      if (input.voucherCode) {
        const v = await lockAndEvaluate(tx, {
          code: input.voucherCode,
          outletId: outlet.id,
          channel: "WEB",
          orderType: input.type,
          paymentMethod: input.paymentMethod,
          lines: pricingLines,
          phone: contactPhone,
          now,
        });
        voucherRow = v.voucher;
        pricingVoucher = v.evaluation.pricingVoucher;
      }

      const pricing = calculatePricing({
        lines: pricingLines,
        voucher: pricingVoucher,
        taxPercent: outlet.taxPercent,
        serviceFee: outlet.serviceFee,
        deliveryFee: q.delivery?.ok ? q.delivery.fee : 0,
        deliverySubsidyMax: 0,
      });

      // The total the customer saw must be the total we charge (FR-11).
      if (pricing.total !== input.expectedTotal) {
        throw new AppError("Total pembayaran berubah. Periksa rincian terbaru sebelum melanjutkan.", 409, "TOTAL_CHANGED", { total: pricing.total });
      }

      const created = await createWithUniqueCode(tx, now, {
        trackingToken: trackingToken(),
        idempotencyKey: input.idempotencyKey,
        outletId: outlet.id,
        customerId: ctx.user?.id ?? null,
        guestName: ctx.user ? null : contactName,
        guestPhone: ctx.user ? null : contactPhone,
        contactName,
        contactPhone,
        channel: "WEB",
        type: input.type,
        scheduledAt,
        addressLabel: input.address?.label || null,
        addressDetail: input.address?.detail ?? null,
        addressLandmark: input.address?.landmark || null,
        addressLat: input.address?.lat ?? null,
        addressLng: input.address?.lng ?? null,
        distanceKm: q.delivery?.distanceKm ?? null,
        status: isOnline ? "AWAITING_PAYMENT" : "PLACED",
        paymentMethod: input.paymentMethod,
        onlineChannel: isOnline ? input.onlineChannel : null,
        paymentStatus: isOnline ? "PENDING" : "UNPAID",
        subtotal: pricing.subtotal,
        discount: pricing.discount,
        tax: pricing.tax,
        serviceFee: pricing.serviceFee,
        deliveryFee: pricing.deliveryFee,
        deliverySubsidy: pricing.deliverySubsidy,
        total: pricing.total,
        voucherId: voucherRow?.id ?? null,
        voucherCode: voucherRow?.code ?? null,
        notes: input.notes || null,
        paymentDueAt: isOnline ? addMinutes(now, paymentMinutes) : null,
        placedAt: isOnline ? null : now,
        acceptDueAt: isOnline ? null : addMinutes(now, outlet.acceptTimeoutMinutes),
        items: {
          create: q.lines.map((l) => ({
            menuItemId: l.itemId,
            name: l.name,
            basePrice: l.basePrice,
            options: l.options.map((o) => ({ group: o.group, choice: o.choice, extraPrice: o.extraPrice })),
            unitPrice: l.unitPrice,
            qty: l.qty,
            lineTotal: l.lineTotal,
            note: l.note || null,
          })),
        },
        events: { create: { fromStatus: null, toStatus: isOnline ? "AWAITING_PAYMENT" : "PLACED", actorId: ctx.user?.id ?? null, note: "Pesanan dibuat" } },
      });

      if (voucherRow && pricing.discount > 0) {
        await tx.voucherRedemption.create({
          data: { voucherId: voucherRow.id, orderId: created.id, userId: ctx.user?.id ?? null, phone: contactPhone, amount: pricing.discount },
        });
      }

      if (ctx.user && input.type === "DELIVERY" && input.address?.save) {
        await tx.address.create({
          data: {
            userId: ctx.user.id,
            label: input.address.label || "Alamat",
            lat: input.address.lat,
            lng: input.address.lng,
            detail: input.address.detail,
            landmark: input.address.landmark || null,
          },
        });
      }
      if (ctx.user && input.marketingConsent && !ctx.user.marketingConsent) {
        await tx.user.update({ where: { id: ctx.user.id }, data: { marketingConsent: true } });
      }
      return created;
    });
  } catch (err) {
    // Double click / retry raced past the first lookup: return the order that won.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      const again = await db.order.findUnique({ where: { idempotencyKey: input.idempotencyKey }, include: { payments: { take: 1, orderBy: { createdAt: "desc" } } } });
      if (again) return resultFor(again, again.payments[0]?.redirectUrl ?? null);
    }
    throw err;
  }

  if (!isOnline) {
    await notifyCustomer(toNotify(order), { kind: "PLACED" });
    return resultFor(order, null);
  }

  // Online payment: create the Snap transaction for exactly order.total.
  try {
    const items = await snapItemsFor(order.id);
    const snap = await createSnapTransaction({
      orderCode: order.code,
      grossAmount: order.total,
      items,
      customer: { name: contactName, phone: contactPhone },
      channel: input.onlineChannel!,
      expiryMinutes: paymentMinutes,
      finishUrl: `${env().APP_URL}/pesanan/${order.code}?t=${order.trackingToken}`,
    });
    await db.payment.create({
      data: {
        orderId: order.id,
        provider: "midtrans",
        amount: order.total,
        status: "PENDING",
        snapToken: snap.token,
        redirectUrl: snap.redirectUrl,
        idempotencyKey: `snap:${input.idempotencyKey}`,
      },
    });
    await notifyCustomer(toNotify(order), { kind: "CREATED_AWAITING_PAYMENT", payUrl: snap.redirectUrl, dueAt: order.paymentDueAt! });
    return resultFor(order, snap.redirectUrl);
  } catch (err) {
    logger.error("snap creation failed, cancelling order", { code: order.code, err });
    await transition(order.id, "CANCELLED", { actor: "SYSTEM" }, { note: "Gagal membuat tagihan online", data: { cancelReason: "Pembayaran online sedang gangguan", paymentStatus: "FAILED" } }).catch(
      () => undefined,
    );
    throw new AppError("Pembayaran online sedang gangguan. Coba lagi atau pilih bayar di tempat.", 502, "PAYMENT_GATEWAY_DOWN");
  }
}

function formatIdr(n: number) {
  return "Rp " + n.toLocaleString("id-ID");
}

async function createWithUniqueCode(tx: Tx, now: Date, data: Omit<Prisma.OrderUncheckedCreateInput, "code">) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = orderCode(now);
    const clash = await tx.order.findUnique({ where: { code }, select: { id: true } });
    if (clash) continue;
    return tx.order.create({ data: { ...data, code } });
  }
  throw new AppError("Gagal membuat kode pesanan. Coba lagi.", 500, "CODE_COLLISION");
}

function resultFor(order: Pick<Order, "code" | "trackingToken">, payUrl: string | null): CheckoutResult {
  return { code: order.code, trackingToken: order.trackingToken, payUrl };
}

async function snapItemsFor(orderId: string): Promise<SnapItem[]> {
  const o = await db.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true } });
  const items: SnapItem[] = o.items.map((i) => ({ id: i.menuItemId ?? i.id, name: i.name, price: i.unitPrice, quantity: i.qty }));
  if (o.discount) items.push({ id: "DISCOUNT", name: `Diskon ${o.voucherCode ?? ""}`.trim(), price: -o.discount, quantity: 1 });
  if (o.tax) items.push({ id: "TAX", name: "Pajak", price: o.tax, quantity: 1 });
  if (o.serviceFee) items.push({ id: "SERVICE", name: "Biaya layanan", price: o.serviceFee, quantity: 1 });
  if (o.deliveryFee) items.push({ id: "DELIVERY", name: "Ongkir", price: o.deliveryFee, quantity: 1 });
  if (o.deliverySubsidy) items.push({ id: "SUBSIDY", name: "Subsidi ongkir", price: -o.deliverySubsidy, quantity: 1 });
  return items;
}

export function toNotify(o: Order): NotifyOrder {
  return {
    code: o.code,
    trackingToken: o.trackingToken,
    contactName: o.contactName,
    contactPhone: o.contactPhone,
    type: o.type,
    total: o.total,
    scheduledAt: o.scheduledAt,
    cancelReason: o.cancelReason,
    refundedAmount: o.refundedAmount,
  };
}

// ---------------------------------------------------------------------------
// Transitions
// ---------------------------------------------------------------------------

export type ActorRef = { actor: Actor; userId?: string | null };

type TransitionOpts = {
  note?: string;
  data?: Prisma.OrderUncheckedUpdateInput;
  now?: Date;
};

const NOTICE_FOR: Partial<Record<OrderStatus, OrderNotice["kind"]>> = {
  ACCEPTED: "ACCEPTED",
  REJECTED: "REJECTED",
  CANCELLED: "CANCELLED",
  READY_FOR_PICKUP: "READY_FOR_PICKUP",
  OUT_FOR_DELIVERY: "OUT_FOR_DELIVERY",
};

/**
 * The only way an order changes status. Validates with the state machine, updates
 * with a compare-and-set on the current status (so two staff clicking at once cannot
 * both win), writes the OrderEvent, and applies money side effects.
 */
export async function transition(orderId: string, to: OrderStatus, who: ActorRef, opts: TransitionOpts = {}): Promise<Order> {
  const now = opts.now ?? new Date();
  const { order, fromStatus } = await db.$transaction(async (tx) => {
    const current = await tx.order.findUnique({ where: { id: orderId }, include: { outlet: { select: { pickupExpiryMinutes: true, acceptTimeoutMinutes: true } } } });
    if (!current) throw notFound("Pesanan tidak ditemukan.");
    try {
      assertTransition(current, to, who.actor);
    } catch (e) {
      if (e instanceof TransitionError) throw new AppError(e.message, e.code === "NOT_ALLOWED" ? 403 : 409, e.code);
      throw e;
    }

    const data: Prisma.OrderUncheckedUpdateInput = { ...(opts.data ?? {}), status: to };
    const tsField = STATUS_TIMESTAMP[to];
    if (tsField) (data as Record<string, unknown>)[tsField] = now;

    if (to === "PLACED") data.acceptDueAt = addMinutes(now, current.outlet.acceptTimeoutMinutes);
    if (to === "READY_FOR_PICKUP") {
      const base = current.scheduledAt && current.scheduledAt > now ? current.scheduledAt : now;
      data.pickupDueAt = addMinutes(base, current.outlet.pickupExpiryMinutes);
    }
    if ((to === "CANCELLED" || to === "REJECTED") && current.paymentStatus === "PAID" && current.paymentMethod === "ONLINE") {
      data.paymentStatus = "REFUND_REQUIRED";
    }
    if (to === "CANCELLED" && current.status === "AWAITING_PAYMENT" && !opts.data?.paymentStatus) {
      data.paymentStatus = "EXPIRED";
    }

    const updated = await tx.order.updateMany({ where: { id: orderId, status: current.status }, data: data as Prisma.OrderUncheckedUpdateManyInput });
    if (updated.count !== 1) throw conflict("Status pesanan baru saja berubah. Muat ulang halaman.", "STALE");

    await tx.orderEvent.create({ data: { orderId, fromStatus: current.status, toStatus: to, actorId: who.userId ?? null, note: opts.note ?? null } });

    if (to === "CANCELLED" || to === "REJECTED") await releaseVoucherForOrder(tx, orderId, now);

    return { order: await tx.order.findUniqueOrThrow({ where: { id: orderId } }), fromStatus: current.status };
  });

  // Side effects outside the transaction; failures are logged, never thrown.
  const notice = NOTICE_FOR[to];
  const skipNotice = to === "CANCELLED" && fromStatus === "AWAITING_PAYMENT" && who.actor === "CUSTOMER";
  if (notice && !skipNotice) await notifyCustomer(toNotify(order), { kind: notice } as OrderNotice);
  if (to === "CANCELLED" && fromStatus === "AWAITING_PAYMENT") await expireTransaction(order.code);
  if (order.paymentStatus === "REFUND_REQUIRED") {
    await notifyOwner(
      `Pesanan ${order.code} ${to === "REJECTED" ? "ditolak" : "dibatalkan"} setelah dibayar online. Proses refund ${formatIdr(order.total)} di dashboard Midtrans lalu tandai di admin.`,
    );
  }
  return order;
}

// ---------------------------------------------------------------------------
// Lazy expiry (no per-minute cron): run whenever orders are read or polled.
// ---------------------------------------------------------------------------

async function expireOne(o: Pick<Order, "id" | "code" | "status" | "paymentMethod">, now: Date) {
  try {
    if (o.status === "AWAITING_PAYMENT") {
      // Before cancelling, ask Midtrans in case the webhook is late.
      const st = await getTransactionStatus(o.code);
      if (st && classifyStatus(st.transaction_status, st.fraud_status) === "PAID") {
        const { applyPaymentNotification } = await import("@/modules/payment/webhook.service");
        await applyPaymentNotification(st, { source: "status-api" });
        return;
      }
      await transition(o.id, "CANCELLED", { actor: "SYSTEM" }, { now, note: "Batas waktu pembayaran habis", data: { cancelReason: "Batas waktu pembayaran habis", paymentStatus: "EXPIRED" } });
    } else if (o.status === "PLACED") {
      await transition(o.id, "CANCELLED", { actor: "SYSTEM" }, { now, note: "Outlet tidak merespons dalam batas waktu", data: { cancelReason: "Outlet tidak merespons dalam batas waktu" } });
    } else if (o.status === "READY_FOR_PICKUP") {
      await transition(o.id, "NOT_PICKED_UP", { actor: "SYSTEM" }, { now, note: "Tidak diambil sampai batas waktu", data: { cancelReason: "Tidak diambil sampai batas waktu" } });
    }
  } catch (err) {
    if (err instanceof AppError && (err.code === "STALE" || err.code === "INVALID_TRANSITION")) return;
    logger.error("lazy expiry failed", { code: o.code, err });
  }
}

const overdueWhere = (now: Date): Prisma.OrderWhereInput => ({
  OR: [
    { status: "AWAITING_PAYMENT", paymentDueAt: { lt: now } },
    { status: "PLACED", acceptDueAt: { lt: now } },
    { status: "READY_FOR_PICKUP", pickupDueAt: { lt: now } },
  ],
});

export async function sweepOverdue(filter: Prisma.OrderWhereInput = {}, now = new Date()): Promise<number> {
  const overdue = await db.order.findMany({ where: { AND: [filter, overdueWhere(now)] }, select: { id: true, code: true, status: true, paymentMethod: true }, take: 100 });
  for (const o of overdue) await expireOne(o, now);
  return overdue.length;
}

export async function sweepOrder(order: Pick<Order, "id" | "code" | "status" | "paymentMethod" | "paymentDueAt" | "acceptDueAt" | "pickupDueAt">, now = new Date()) {
  const due =
    (order.status === "AWAITING_PAYMENT" && order.paymentDueAt && order.paymentDueAt < now) ||
    (order.status === "PLACED" && order.acceptDueAt && order.acceptDueAt < now) ||
    (order.status === "READY_FOR_PICKUP" && order.pickupDueAt && order.pickupDueAt < now);
  if (due) await expireOne(order, now);
  return Boolean(due);
}

// ---------------------------------------------------------------------------
// Payment at the counter / cash to courier
// ---------------------------------------------------------------------------

export async function confirmCounterPayment(orderId: string, user: SessionUser) {
  const now = new Date();
  await db.$transaction(async (tx) => {
    const o = await tx.order.findUnique({ where: { id: orderId } });
    if (!o) throw notFound("Pesanan tidak ditemukan.");
    if (o.paymentMethod !== "PAY_AT_PLACE" || o.type !== "PICKUP") throw new AppError("Konfirmasi kasir hanya untuk pickup bayar di tempat.", 409);
    if (o.paymentStatus === "PAID") return;
    if (!["PLACED", "ACCEPTED", "PREPARING", "READY_FOR_PICKUP"].includes(o.status)) throw new AppError("Pesanan ini tidak aktif.", 409);
    await tx.order.update({ where: { id: orderId }, data: { paymentStatus: "PAID", paidAt: now } });
    await tx.orderEvent.create({ data: { orderId, fromStatus: o.status, toStatus: o.status, actorId: user.id, note: "Pembayaran di kasir dikonfirmasi" } });
  });
}

export async function markCashReceived(orderId: string, user: SessionUser) {
  const now = new Date();
  await db.$transaction(async (tx) => {
    const o = await tx.order.findUnique({ where: { id: orderId } });
    if (!o) throw notFound("Pesanan tidak ditemukan.");
    if (user.role === "COURIER" && o.courierId !== user.id) throw forbidden("Pesanan ini bukan tugasmu.");
    if (o.paymentMethod !== "PAY_AT_PLACE" || o.type !== "DELIVERY") throw new AppError("Pesanan ini tidak dibayar tunai ke kurir.", 409);
    if (o.cashReceivedAt) return;
    if (!["COURIER_ASSIGNED", "OUT_FOR_DELIVERY"].includes(o.status)) throw new AppError("Pesanan ini tidak sedang diantar.", 409);
    await tx.order.update({ where: { id: orderId }, data: { cashReceivedAt: now, paymentStatus: "PAID", paidAt: now } });
    await tx.orderEvent.create({ data: { orderId, fromStatus: o.status, toStatus: o.status, actorId: user.id, note: `Tunai diterima kurir: ${formatIdr(o.total)}` } });
  });
}

export async function assignCourier(orderId: string, courierId: string, user: SessionUser) {
  const courier = await db.user.findFirst({ where: { id: courierId, role: "COURIER", isActive: true, deletedAt: null } });
  if (!courier) throw new AppError("Kurir tidak ditemukan atau nonaktif.", 422);
  const o = await db.order.findUnique({ where: { id: orderId } });
  if (!o) throw notFound("Pesanan tidak ditemukan.");
  if (courier.outletId && courier.outletId !== o.outletId) throw new AppError("Kurir ini milik outlet lain.", 422);
  if (o.status === "COURIER_ASSIGNED") {
    // Reassign: one active courier per order (FR-23).
    const r = await db.order.updateMany({ where: { id: orderId, status: "COURIER_ASSIGNED" }, data: { courierId } });
    if (r.count !== 1) throw conflict("Status pesanan baru saja berubah. Muat ulang halaman.", "STALE");
    await db.orderEvent.create({ data: { orderId, fromStatus: o.status, toStatus: o.status, actorId: user.id, note: `Kurir diganti ke ${courier.name}` } });
    return;
  }
  await transition(orderId, "COURIER_ASSIGNED", { actor: user.role, userId: user.id }, { data: { courierId }, note: `Ditugaskan ke ${courier.name}` });
}

// ---------------------------------------------------------------------------
// Refund (marked here after the money is returned in the Midtrans dashboard)
// ---------------------------------------------------------------------------

export async function markRefund(orderId: string, amount: number, reason: string, user: SessionUser) {
  if (!reason.trim()) throw new AppError("Alasan refund wajib diisi.", 422);
  const now = new Date();
  const order = await db.$transaction(async (tx) => {
    const o = await tx.order.findUnique({ where: { id: orderId } });
    if (!o) throw notFound("Pesanan tidak ditemukan.");
    if (o.paymentMethod !== "ONLINE") throw new AppError("Refund hanya untuk pembayaran online.", 409);
    if (!["PAID", "REFUND_REQUIRED", "PARTIALLY_REFUNDED"].includes(o.paymentStatus)) throw new AppError("Pesanan ini belum dibayar atau sudah direfund penuh.", 409);
    if (!["COMPLETED", "CANCELLED", "REJECTED", "DELIVERY_FAILED", "NOT_PICKED_UP"].includes(o.status)) {
      throw new AppError("Batalkan pesanan dulu sebelum refund penuh, atau tunggu sampai selesai.", 409);
    }
    const remaining = o.total - o.refundedAmount;
    if (!Number.isInteger(amount) || amount <= 0 || amount > remaining) throw new AppError(`Nominal refund harus 1 sampai ${formatIdr(remaining)}.`, 422);
    const full = o.refundedAmount + amount === o.total;
    const after = await tx.order.update({
      where: { id: orderId },
      data: { refundedAmount: { increment: amount }, paymentStatus: full ? "REFUNDED" : "PARTIALLY_REFUNDED" },
    });
    if (full) await releaseVoucherForOrder(tx, orderId, now);
    await tx.orderEvent.create({ data: { orderId, fromStatus: o.status, toStatus: o.status, actorId: user.id, note: `Refund ${full ? "penuh" : "sebagian"} ${formatIdr(amount)}: ${reason}` } });
    await tx.auditLog.create({
      data: {
        actorId: user.id,
        action: "order.refund",
        entity: "Order",
        entityId: orderId,
        before: { paymentStatus: o.paymentStatus, refundedAmount: o.refundedAmount },
        after: { paymentStatus: after.paymentStatus, refundedAmount: after.refundedAmount, amount, reason },
      },
    });
    return after;
  });
  await notifyCustomer(toNotify(order), { kind: "REFUND", amount });
  return order;
}

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

export const orderDetailInclude = {
  items: true,
  events: { orderBy: { createdAt: "asc" as const }, include: { actor: { select: { name: true, role: true } } } },
  courier: { select: { id: true, name: true, phone: true } },
  payments: { orderBy: { createdAt: "desc" as const }, take: 1 },
  outlet: { select: { prepMinutes: true } },
} satisfies Prisma.OrderInclude;

/** Customer-facing read: owner, or anyone holding the tracking token. Runs lazy expiry first. */
export async function getTrackedOrder(code: string, token: string | null, user: SessionUser | null) {
  let order = await db.order.findUnique({ where: { code }, include: orderDetailInclude });
  if (!order) return null;
  const isOwner = user && order.customerId === user.id;
  const hasToken = token && token === order.trackingToken;
  const isStaff = user && user.role !== "CUSTOMER";
  if (!isOwner && !hasToken && !isStaff) return null;
  if (await sweepOrder(order)) order = await db.order.findUniqueOrThrow({ where: { code }, include: orderDetailInclude });
  return order;
}

export type TrackedOrder = NonNullable<Awaited<ReturnType<typeof getTrackedOrder>>>;

export async function customerCancel(code: string, token: string | null, user: SessionUser | null) {
  const order = await getTrackedOrder(code, token, user);
  if (!order) throw notFound("Pesanan tidak ditemukan.");
  if (user && user.role !== "CUSTOMER" && order.customerId !== user.id && token !== order.trackingToken) throw forbidden();
  if (!CUSTOMER_CANCELLABLE.includes(order.status)) {
    throw new AppError("Pesanan sudah mulai disiapkan sehingga tidak bisa dibatalkan. Hubungi CS Sarifa lewat WhatsApp.", 409, "NOT_CANCELLABLE");
  }
  return transition(order.id, "CANCELLED", { actor: "CUSTOMER", userId: user?.role === "CUSTOMER" ? user.id : null }, { note: "Dibatalkan pelanggan", data: { cancelReason: "Dibatalkan pelanggan" } });
}
