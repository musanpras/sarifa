import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { createOrder, transition, sweepOverdue, assignCourier, markCashReceived, confirmCounterPayment, customerCancel, markRefund } from "./order.service";
import type { CheckoutInput } from "./schemas";
import { key, outbox, resetDb, seedBasics, sessionOf } from "../../../test/db-helpers";

let s: Awaited<ReturnType<typeof seedBasics>>;

beforeEach(async () => {
  await resetDb();
  s = await seedBasics();
});

const base = (over: Partial<CheckoutInput> = {}): CheckoutInput => ({
  idempotencyKey: key(),
  lines: [{ itemId: s.nasi.id, choiceIds: [], qty: 2, note: "" }],
  type: "PICKUP",
  scheduledAt: null,
  address: null,
  voucherCode: null,
  paymentMethod: "PAY_AT_PLACE",
  onlineChannel: null,
  notes: "",
  guestName: "Budi",
  expectedTotal: 50000,
  acceptTerms: true,
  marketingConsent: false,
  ...over,
});
const guest = (phone = "6281111111111") => ({ user: null, guestPhone: phone });

describe("createOrder", () => {
  it("creates a pay-at-place pickup that goes straight to the outlet", async () => {
    const r = await createOrder(base(), guest());
    const o = await db.order.findUniqueOrThrow({ where: { code: r.code } });
    expect(o).toMatchObject({ status: "PLACED", paymentStatus: "UNPAID", total: 50000, channel: "WEB" });
    expect(o.acceptDueAt!.getTime()).toBeGreaterThan(Date.now());
    expect(r.code).toMatch(/^SRF-\d{6}-[A-Z2-9]{4}$/);
    expect(outbox.some((m) => m.body.includes(r.code))).toBe(true);
  });

  it("is idempotent: a double click returns the same order", async () => {
    const input = base();
    const [a, b] = await Promise.all([createOrder(input, guest()), createOrder(input, guest())]);
    const c = await createOrder(input, guest());
    expect(a.code).toBe(b.code);
    expect(c.code).toBe(a.code);
    expect(await db.order.count()).toBe(1);
  });

  it("requires an OTP-verified phone for guests", async () => {
    await expect(createOrder(base(), { user: null, guestPhone: null })).rejects.toMatchObject({ code: "PHONE_NOT_VERIFIED" });
  });

  it("rejects when the displayed total differs from the server total", async () => {
    await expect(createOrder(base({ expectedTotal: 49000 }), guest())).rejects.toMatchObject({ code: "TOTAL_CHANGED" });
  });

  it("rejects sold-out items and price changes before payment", async () => {
    await db.menuItem.update({ where: { id: s.nasi.id }, data: { isAvailable: false } });
    await expect(createOrder(base(), guest())).rejects.toMatchObject({ code: "CART_CHANGED" });
    await db.menuItem.update({ where: { id: s.nasi.id }, data: { isAvailable: true, priceOnline: 26000 } });
    await expect(createOrder(base({ lines: [{ itemId: s.nasi.id, choiceIds: [], qty: 2, note: "", seenUnitPrice: 25000 }] }), guest())).rejects.toMatchObject({ code: "CART_CHANGED" });
  });

  it("rejects checkout while the store or delivery is closed (rule 7)", async () => {
    await db.outlet.update({ where: { id: s.outlet.id }, data: { isDeliveryOpen: false } });
    const addr = { lat: 0.51, lng: 101.45, detail: "Jl. Contoh No. 1", landmark: "", label: "", save: false };
    await expect(createOrder(base({ type: "DELIVERY", address: addr }), guest())).rejects.toMatchObject({ code: "DELIVERY_CLOSED" });
    await expect(createOrder(base(), guest())).resolves.toBeTruthy(); // pickup still works
    await db.outlet.update({ where: { id: s.outlet.id }, data: { isOpen: false } });
    await expect(createOrder(base(), guest())).rejects.toMatchObject({ code: "STORE_CLOSED" });
  });

  it("rejects delivery outside the radius", async () => {
    const far = { lat: 1.2, lng: 101.45, detail: "Jauh sekali", landmark: "", label: "", save: false };
    await expect(createOrder(base({ type: "DELIVERY", address: far }), guest())).rejects.toMatchObject({ code: "OUT_OF_RANGE" });
  });

  it("respects the pay-at-place switch per order type", async () => {
    await db.outlet.update({ where: { id: s.outlet.id }, data: { paymentSettings: { payAtPlace: { pickup: true, delivery: false }, online: { QRIS_EWALLET: true, VA: true } } } });
    const addr = { lat: 0.51, lng: 101.45, detail: "Jl. Contoh No. 1", landmark: "", label: "", save: false };
    await expect(createOrder(base({ type: "DELIVERY", address: addr }), guest())).rejects.toMatchObject({ code: "PAY_AT_PLACE_DISABLED" });
  });

  it("cancels the order when the gateway is down and tells the customer", async () => {
    await expect(createOrder(base({ paymentMethod: "ONLINE", onlineChannel: "QRIS_EWALLET" }), guest())).rejects.toMatchObject({ code: "PAYMENT_GATEWAY_DOWN" });
    const o = await db.order.findFirstOrThrow();
    expect(o.status).toBe("CANCELLED");
  });
});

describe("vouchers at checkout", () => {
  const voucher = (over = {}) =>
    db.voucher.create({
      data: { code: "HEMAT", type: "FIXED", value: 5000, startsAt: new Date(Date.now() - 3600_000), endsAt: new Date(Date.now() + 86400_000), ...over },
    });

  it("applies the discount and records the redemption", async () => {
    await voucher();
    const r = await createOrder(base({ voucherCode: "hemat", expectedTotal: 45000 }), guest());
    const o = await db.order.findUniqueOrThrow({ where: { code: r.code }, include: { redemptions: true } });
    expect(o.discount).toBe(5000);
    expect(o.redemptions[0]).toMatchObject({ amount: 5000, status: "APPLIED", phone: "6281111111111" });
  });

  it("never exceeds the total quota under concurrent checkouts", async () => {
    await voucher({ totalQuota: 1 });
    const results = await Promise.allSettled(
      ["6281000000001", "6281000000002", "6281000000003", "6281000000004"].map((p) => createOrder(base({ voucherCode: "HEMAT", expectedTotal: 45000 }), guest(p))),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await db.voucherRedemption.count({ where: { status: "APPLIED" } })).toBe(1);
  });

  it("never exceeds the daily budget under concurrent checkouts", async () => {
    await voucher({ dailyBudget: 10000 });
    const results = await Promise.allSettled(["6281000000001", "6281000000002", "6281000000003"].map((p) => createOrder(base({ voucherCode: "HEMAT", expectedTotal: 45000 }), guest(p))));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(2);
    const spent = await db.voucherRedemption.aggregate({ _sum: { amount: true } });
    expect(spent._sum.amount).toBe(10000);
  });

  it("enforces the per-user quota by phone", async () => {
    await voucher({ perUserQuota: 1 });
    await createOrder(base({ voucherCode: "HEMAT", expectedTotal: 45000 }), guest());
    await expect(createOrder(base({ voucherCode: "HEMAT", expectedTotal: 45000 }), guest())).rejects.toMatchObject({ code: "VOUCHER_USER_QUOTA" });
  });

  it("rejects an app-only voucher on the website", async () => {
    await voucher({ appOnly: true });
    await expect(createOrder(base({ voucherCode: "HEMAT", expectedTotal: 45000 }), guest())).rejects.toMatchObject({
      code: "VOUCHER_APP_ONLY",
      message: expect.stringContaining("Voucher ini khusus aplikasi Sarifa"),
    });
  });

  it("releases the voucher when the order is cancelled while the period runs", async () => {
    await voucher({ totalQuota: 1 });
    const r = await createOrder(base({ voucherCode: "HEMAT", expectedTotal: 45000 }), guest());
    await customerCancel(r.code, r.trackingToken, null);
    expect((await db.voucherRedemption.findFirstOrThrow()).status).toBe("RELEASED");
    // quota is available again
    await expect(createOrder(base({ voucherCode: "HEMAT", expectedTotal: 45000 }), guest("6289999999999"))).resolves.toBeTruthy();
  });

  it("keeps the redemption when the voucher period is over", async () => {
    const v = await voucher();
    const r = await createOrder(base({ voucherCode: "HEMAT", expectedTotal: 45000 }), guest());
    await db.voucher.update({ where: { id: v.id }, data: { endsAt: new Date(Date.now() - 1000) } });
    await customerCancel(r.code, r.trackingToken, null);
    expect((await db.voucherRedemption.findFirstOrThrow()).status).toBe("APPLIED");
  });
});

describe("order lifecycle", () => {
  const addr = { lat: 0.51, lng: 101.45, detail: "Jl. Contoh No. 1", landmark: "Pagar hijau", label: "", save: false };

  it("delivery + bayar di tempat: accept, assign courier, deliver, cash, complete", async () => {
    const r = await createOrder(base({ type: "DELIVERY", address: addr }), guest());
    const o = await db.order.findUniqueOrThrow({ where: { code: r.code } });
    const staff = sessionOf(s.staff);
    const courier = sessionOf(s.courier);

    await transition(o.id, "ACCEPTED", { actor: "STAFF", userId: s.staff.id });
    await transition(o.id, "PREPARING", { actor: "STAFF", userId: s.staff.id });
    await assignCourier(o.id, s.courier.id, staff);
    await transition(o.id, "OUT_FOR_DELIVERY", { actor: "COURIER", userId: s.courier.id });
    await expect(transition(o.id, "COMPLETED", { actor: "COURIER", userId: s.courier.id })).rejects.toMatchObject({ code: "PRECONDITION" });
    await markCashReceived(o.id, courier);
    const done = await transition(o.id, "COMPLETED", { actor: "COURIER", userId: s.courier.id });
    expect(done).toMatchObject({ status: "COMPLETED", paymentStatus: "PAID", courierId: s.courier.id });
    expect(done.cashReceivedAt).toBeTruthy();

    const events = await db.orderEvent.findMany({ where: { orderId: o.id }, orderBy: { createdAt: "asc" } });
    expect(events.map((e) => e.toStatus)).toEqual(["PLACED", "ACCEPTED", "PREPARING", "COURIER_ASSIGNED", "OUT_FOR_DELIVERY", "OUT_FOR_DELIVERY", "COMPLETED"]);
  });

  it("couriers cannot mark cash on someone else's order", async () => {
    const r = await createOrder(base({ type: "DELIVERY", address: addr }), guest());
    const o = await db.order.findUniqueOrThrow({ where: { code: r.code } });
    await transition(o.id, "ACCEPTED", { actor: "STAFF" });
    await transition(o.id, "PREPARING", { actor: "STAFF" });
    await assignCourier(o.id, s.courier.id, sessionOf(s.staff));
    const other = await db.user.create({ data: { name: "Kurir 2", username: "k2", role: "COURIER", outletId: s.outlet.id } });
    await expect(markCashReceived(o.id, sessionOf(other))).rejects.toMatchObject({ status: 403 });
  });

  it("pickup bayar di tempat needs cashier confirmation before completion", async () => {
    const r = await createOrder(base(), guest());
    const o = await db.order.findUniqueOrThrow({ where: { code: r.code } });
    for (const st of ["ACCEPTED", "PREPARING", "READY_FOR_PICKUP"] as const) await transition(o.id, st, { actor: "STAFF" });
    await expect(transition(o.id, "COMPLETED", { actor: "STAFF" })).rejects.toMatchObject({ code: "PRECONDITION" });
    await confirmCounterPayment(o.id, sessionOf(s.staff));
    await expect(transition(o.id, "COMPLETED", { actor: "STAFF" })).resolves.toMatchObject({ status: "COMPLETED" });
  });

  it("two staff accepting at once: exactly one wins", async () => {
    const r = await createOrder(base(), guest());
    const o = await db.order.findUniqueOrThrow({ where: { code: r.code } });
    const res = await Promise.allSettled([transition(o.id, "ACCEPTED", { actor: "STAFF" }), transition(o.id, "REJECTED", { actor: "STAFF" })]);
    expect(res.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  });

  it("customer cannot cancel once preparing", async () => {
    const r = await createOrder(base(), guest());
    const o = await db.order.findUniqueOrThrow({ where: { code: r.code } });
    await transition(o.id, "ACCEPTED", { actor: "STAFF" });
    await transition(o.id, "PREPARING", { actor: "STAFF" });
    await expect(customerCancel(r.code, r.trackingToken, null)).rejects.toMatchObject({ status: 409 });
  });

  it("customer cannot cancel without the tracking token", async () => {
    const r = await createOrder(base(), guest());
    await expect(customerCancel(r.code, "wrong", null)).rejects.toMatchObject({ status: 404 });
  });
});

describe("lazy expiry", () => {
  it("cancels a placed order the outlet did not answer in time", async () => {
    const r = await createOrder(base(), guest());
    await db.order.update({ where: { code: r.code }, data: { acceptDueAt: new Date(Date.now() - 1000) } });
    expect(await sweepOverdue()).toBe(1);
    expect(await db.order.findUniqueOrThrow({ where: { code: r.code } })).toMatchObject({ status: "CANCELLED", cancelReason: "Outlet tidak merespons dalam batas waktu" });
  });

  it("flags a paid online order for refund when the outlet does not answer", async () => {
    const r = await createOrder(base(), guest());
    await db.order.update({ where: { code: r.code }, data: { paymentMethod: "ONLINE", paymentStatus: "PAID", acceptDueAt: new Date(Date.now() - 1000) } });
    await sweepOverdue();
    expect(await db.order.findUniqueOrThrow({ where: { code: r.code } })).toMatchObject({ status: "CANCELLED", paymentStatus: "REFUND_REQUIRED" });
  });

  it("marks an uncollected pickup as NOT_PICKED_UP after the deadline", async () => {
    const r = await createOrder(base(), guest());
    const o = await db.order.findUniqueOrThrow({ where: { code: r.code } });
    for (const st of ["ACCEPTED", "PREPARING", "READY_FOR_PICKUP"] as const) await transition(o.id, st, { actor: "STAFF" });
    const ready = await db.order.findUniqueOrThrow({ where: { id: o.id } });
    expect(ready.pickupDueAt!.getTime() - ready.readyAt!.getTime()).toBe(120 * 60_000);
    await db.order.update({ where: { id: o.id }, data: { pickupDueAt: new Date(Date.now() - 1000) } });
    await sweepOverdue();
    expect((await db.order.findUniqueOrThrow({ where: { id: o.id } })).status).toBe("NOT_PICKED_UP");
  });

  it("does nothing for orders that are not overdue", async () => {
    await createOrder(base(), guest());
    expect(await sweepOverdue()).toBe(0);
  });
});

describe("refunds", () => {
  it("marks partial then full refund with audit log and releases the voucher on full", async () => {
    await db.voucher.create({ data: { code: "HEMAT", type: "FIXED", value: 5000, startsAt: new Date(Date.now() - 1000), endsAt: new Date(Date.now() + 86400_000) } });
    const r = await createOrder(base({ voucherCode: "HEMAT", expectedTotal: 45000 }), guest());
    const o = await db.order.findUniqueOrThrow({ where: { code: r.code } });
    await db.order.update({ where: { id: o.id }, data: { paymentMethod: "ONLINE", paymentStatus: "PAID" } });
    await transition(o.id, "REJECTED", { actor: "STAFF" }, { data: { cancelReason: "Stok habis" } });
    // rejection already released the voucher and flagged the refund
    expect((await db.order.findUniqueOrThrow({ where: { id: o.id } })).paymentStatus).toBe("REFUND_REQUIRED");
    const admin = sessionOf(s.admin);
    await expect(markRefund(o.id, 1000, "", admin)).rejects.toMatchObject({ status: 422 });
    await markRefund(o.id, 5000, "Sebagian", admin);
    expect((await db.order.findUniqueOrThrow({ where: { id: o.id } })).paymentStatus).toBe("PARTIALLY_REFUNDED");
    await expect(markRefund(o.id, 50000, "Terlalu besar", admin)).rejects.toMatchObject({ status: 422 });
    await markRefund(o.id, 40000, "Sisa", admin);
    expect(await db.order.findUniqueOrThrow({ where: { id: o.id } })).toMatchObject({ paymentStatus: "REFUNDED", refundedAmount: 45000 });
    expect(await db.auditLog.count({ where: { action: "order.refund" } })).toBe(2);
  });
});
