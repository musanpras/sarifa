import "server-only";
import { maskPhone } from "@/lib/phone";
import type { TrackedOrder } from "./order.service";
import { CUSTOMER_CANCELLABLE, isTerminal, STATUS_LABEL, timelineFor } from "./state-machine";

/**
 * Rough promise to the customer: pickup = accepted + prep time (or the chosen slot);
 * delivery adds ~4 minutes per km with a 10 minute floor. Shown as "perkiraan".
 */
export function estimateFor(o: Pick<TrackedOrder, "type" | "status" | "scheduledAt" | "acceptedAt" | "createdAt" | "distanceKm"> & { outlet: { prepMinutes: number } }): string | null {
  if (["COMPLETED", "CANCELLED", "REJECTED", "NOT_PICKED_UP", "DELIVERY_FAILED", "AWAITING_PAYMENT"].includes(o.status)) return null;
  const start = (o.acceptedAt ?? o.createdAt).getTime();
  let t = start + o.outlet.prepMinutes * 60_000;
  if (o.scheduledAt && o.scheduledAt.getTime() > t) t = o.scheduledAt.getTime();
  if (o.type === "DELIVERY") t += Math.max(10, Math.round((o.distanceKm ?? 0) * 4)) * 60_000;
  return new Date(t).toISOString();
}

/** What the customer status page receives. No internal ids beyond what it needs. */
export function publicOrder(o: TrackedOrder) {
  const payUrl = o.status === "AWAITING_PAYMENT" ? (o.payments[0]?.redirectUrl ?? null) : null;
  return {
    code: o.code,
    status: o.status,
    statusLabel: STATUS_LABEL[o.status],
    type: o.type,
    paymentMethod: o.paymentMethod,
    onlineChannel: o.onlineChannel,
    paymentStatus: o.paymentStatus,
    timeline: timelineFor(o.type, o.paymentMethod),
    events: o.events.filter((e) => e.fromStatus !== e.toStatus).map((e) => ({ status: e.toStatus, at: e.createdAt.toISOString() })),
    isTerminal: isTerminal(o.status),
    canCancel: CUSTOMER_CANCELLABLE.includes(o.status),
    contactName: o.contactName,
    contactPhone: maskPhone(o.contactPhone),
    scheduledAt: o.scheduledAt?.toISOString() ?? null,
    addressDetail: o.addressDetail,
    addressLandmark: o.addressLandmark,
    distanceKm: o.distanceKm,
    items: o.items.map((i) => ({
      id: i.id,
      name: i.name,
      qty: i.qty,
      unitPrice: i.unitPrice,
      lineTotal: i.lineTotal,
      note: i.note,
      options: i.options as { group: string; choice: string; extraPrice: number }[],
    })),
    subtotal: o.subtotal,
    discount: o.discount,
    voucherCode: o.voucherCode,
    tax: o.tax,
    serviceFee: o.serviceFee,
    deliveryFee: o.deliveryFee,
    deliverySubsidy: o.deliverySubsidy,
    total: o.total,
    refundedAmount: o.refundedAmount,
    notes: o.notes,
    cancelReason: o.cancelReason,
    failReason: o.failReason,
    paymentDueAt: o.paymentDueAt?.toISOString() ?? null,
    acceptedAt: o.acceptedAt?.toISOString() ?? null,
    readyAt: o.readyAt?.toISOString() ?? null,
    createdAt: o.createdAt.toISOString(),
    payUrl,
    estimateAt: estimateFor(o),
    courierName: o.courier?.name ?? null,
  };
}

export type PublicOrder = ReturnType<typeof publicOrder>;
