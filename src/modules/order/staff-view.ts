import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { canSeeCustomerContact } from "@/modules/auth/permissions";
import type { SessionUser } from "@/modules/auth/session";
import { maskPhone } from "@/lib/phone";
import { STATUS_LABEL } from "./state-machine";

export const staffOrderInclude = {
  items: true,
  courier: { select: { id: true, name: true } },
} satisfies Prisma.OrderInclude;

type StaffOrderRow = Prisma.OrderGetPayload<{ include: typeof staffOrderInclude }>;

/** Order as seen by staff/courier. Phone and address only when the role may see them (PRD access table). */
export function staffOrder(o: StaffOrderRow, user: SessionUser) {
  const contact = canSeeCustomerContact(user.role, user.id, o);
  return {
    id: o.id,
    code: o.code,
    status: o.status,
    statusLabel: STATUS_LABEL[o.status],
    type: o.type,
    channel: o.channel,
    paymentMethod: o.paymentMethod,
    onlineChannel: o.onlineChannel,
    paymentStatus: o.paymentStatus,
    contactName: o.contactName,
    contactPhone: contact ? o.contactPhone : maskPhone(o.contactPhone),
    canContact: contact,
    scheduledAt: o.scheduledAt?.toISOString() ?? null,
    addressDetail: contact ? o.addressDetail : null,
    addressLandmark: contact ? o.addressLandmark : null,
    addressLat: contact ? o.addressLat : null,
    addressLng: contact ? o.addressLng : null,
    distanceKm: o.distanceKm,
    items: o.items.map((i) => ({ id: i.id, name: i.name, qty: i.qty, note: i.note, options: i.options as { group: string; choice: string }[] })),
    subtotal: o.subtotal,
    discount: o.discount,
    deliveryFee: o.deliveryFee,
    total: o.total,
    notes: o.notes,
    courier: o.courier,
    cashReceivedAt: o.cashReceivedAt?.toISOString() ?? null,
    placedAt: o.placedAt?.toISOString() ?? null,
    acceptDueAt: o.acceptDueAt?.toISOString() ?? null,
    pickupDueAt: o.pickupDueAt?.toISOString() ?? null,
    createdAt: o.createdAt.toISOString(),
    cancelReason: o.cancelReason,
    failReason: o.failReason,
  };
}

export type StaffOrder = ReturnType<typeof staffOrder>;
