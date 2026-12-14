/**
 * The single order state machine. Every status change in the system goes through
 * `assertTransition`, which rejects transitions that are not listed here.
 */
import type { OrderStatus, OrderType, PaymentMethod, Role } from "@/generated/prisma/enums";

/** Who is driving the change. SYSTEM = webhook, lazy expiry, cron. */
export type Actor = Role | "SYSTEM";

type Rule = {
  to: OrderStatus;
  actors: Actor[];
  /** limit to one order type */
  type?: OrderType;
};

const STAFF_SIDE: Actor[] = ["STAFF", "OUTLET_ADMIN", "SUPER_ADMIN"];
const ADMINS: Actor[] = ["OUTLET_ADMIN", "SUPER_ADMIN"];

export const TRANSITIONS: Record<OrderStatus, Rule[]> = {
  AWAITING_PAYMENT: [
    { to: "PLACED", actors: ["SYSTEM"] },
    { to: "CANCELLED", actors: ["SYSTEM", "CUSTOMER", ...ADMINS] },
  ],
  PLACED: [
    { to: "ACCEPTED", actors: STAFF_SIDE },
    { to: "REJECTED", actors: STAFF_SIDE },
    { to: "CANCELLED", actors: ["SYSTEM", "CUSTOMER", ...ADMINS] },
  ],
  ACCEPTED: [
    { to: "PREPARING", actors: STAFF_SIDE },
    { to: "CANCELLED", actors: ["CUSTOMER", ...ADMINS] },
  ],
  PREPARING: [
    { to: "READY_FOR_PICKUP", actors: STAFF_SIDE, type: "PICKUP" },
    { to: "COURIER_ASSIGNED", actors: STAFF_SIDE, type: "DELIVERY" },
    { to: "CANCELLED", actors: ADMINS },
  ],
  READY_FOR_PICKUP: [
    { to: "COMPLETED", actors: STAFF_SIDE, type: "PICKUP" },
    { to: "NOT_PICKED_UP", actors: ["SYSTEM", ...STAFF_SIDE], type: "PICKUP" },
    { to: "CANCELLED", actors: ADMINS, type: "PICKUP" },
  ],
  COURIER_ASSIGNED: [
    { to: "OUT_FOR_DELIVERY", actors: ["COURIER", "SUPER_ADMIN"], type: "DELIVERY" },
    { to: "CANCELLED", actors: ADMINS, type: "DELIVERY" },
  ],
  OUT_FOR_DELIVERY: [
    { to: "COMPLETED", actors: ["COURIER", "SUPER_ADMIN"], type: "DELIVERY" },
    { to: "DELIVERY_FAILED", actors: ["COURIER", "SUPER_ADMIN"], type: "DELIVERY" },
  ],
  COMPLETED: [],
  CANCELLED: [],
  REJECTED: [],
  NOT_PICKED_UP: [],
  DELIVERY_FAILED: [],
};

export const TERMINAL: OrderStatus[] = ["COMPLETED", "CANCELLED", "REJECTED", "NOT_PICKED_UP", "DELIVERY_FAILED"];
export const ACTIVE_FOR_OUTLET: OrderStatus[] = ["PLACED", "ACCEPTED", "PREPARING", "READY_FOR_PICKUP", "COURIER_ASSIGNED", "OUT_FOR_DELIVERY"];

export const isTerminal = (s: OrderStatus) => TERMINAL.includes(s);

export type TransitionOrder = {
  status: OrderStatus;
  type: OrderType;
  paymentMethod: PaymentMethod;
  paymentStatus: string;
  cashReceivedAt: Date | null;
};

export class TransitionError extends Error {
  constructor(
    message: string,
    public code: "INVALID_TRANSITION" | "NOT_ALLOWED" | "PRECONDITION",
  ) {
    super(message);
    this.name = "TransitionError";
  }
}

export function findRule(from: OrderStatus, to: OrderStatus, type: OrderType): Rule | undefined {
  return TRANSITIONS[from].find((r) => r.to === to && (!r.type || r.type === type));
}

export function canTransition(order: TransitionOrder, to: OrderStatus, actor: Actor): boolean {
  try {
    assertTransition(order, to, actor);
    return true;
  } catch {
    return false;
  }
}

export function assertTransition(order: TransitionOrder, to: OrderStatus, actor: Actor): void {
  const rule = findRule(order.status, to, order.type);
  if (!rule) {
    throw new TransitionError(`Status pesanan tidak bisa diubah dari ${STATUS_LABEL[order.status]} ke ${STATUS_LABEL[to]}.`, "INVALID_TRANSITION");
  }
  if (!rule.actors.includes(actor)) {
    throw new TransitionError("Kamu tidak punya akses untuk mengubah status ini.", "NOT_ALLOWED");
  }
  if (to === "COMPLETED") {
    if (order.type === "DELIVERY" && order.paymentMethod === "PAY_AT_PLACE" && !order.cashReceivedAt) {
      throw new TransitionError("Tandai tunai diterima sebelum menyelesaikan pesanan.", "PRECONDITION");
    }
    if (order.type === "PICKUP" && order.paymentStatus !== "PAID") {
      throw new TransitionError("Konfirmasi pembayaran di kasir sebelum menyelesaikan pesanan.", "PRECONDITION");
    }
  }
}

/** Customer self-cancel is allowed only before the kitchen starts (PRD). */
export const CUSTOMER_CANCELLABLE: OrderStatus[] = ["AWAITING_PAYMENT", "PLACED", "ACCEPTED"];

export const STATUS_LABEL: Record<OrderStatus, string> = {
  AWAITING_PAYMENT: "Menunggu pembayaran",
  PLACED: "Pesanan masuk",
  ACCEPTED: "Diterima outlet",
  PREPARING: "Sedang disiapkan",
  READY_FOR_PICKUP: "Siap diambil",
  COURIER_ASSIGNED: "Kurir ditugaskan",
  OUT_FOR_DELIVERY: "Dalam pengantaran",
  COMPLETED: "Selesai",
  CANCELLED: "Dibatalkan",
  REJECTED: "Ditolak outlet",
  NOT_PICKED_UP: "Tidak diambil",
  DELIVERY_FAILED: "Gagal antar",
};

/** The happy path shown on the customer timeline. */
export function timelineFor(type: OrderType, paymentMethod: PaymentMethod): OrderStatus[] {
  const head: OrderStatus[] = paymentMethod === "ONLINE" ? ["AWAITING_PAYMENT", "PLACED"] : ["PLACED"];
  const tail: OrderStatus[] = type === "PICKUP" ? ["READY_FOR_PICKUP", "COMPLETED"] : ["COURIER_ASSIGNED", "OUT_FOR_DELIVERY", "COMPLETED"];
  return [...head, "ACCEPTED", "PREPARING", ...tail];
}

/** Timestamp field updated when entering a status. */
export const STATUS_TIMESTAMP: Partial<Record<OrderStatus, string>> = {
  PLACED: "placedAt",
  ACCEPTED: "acceptedAt",
  PREPARING: "preparingAt",
  READY_FOR_PICKUP: "readyAt",
  COURIER_ASSIGNED: "assignedAt",
  OUT_FOR_DELIVERY: "outForDeliveryAt",
  COMPLETED: "completedAt",
  CANCELLED: "cancelledAt",
  REJECTED: "cancelledAt",
  NOT_PICKED_UP: "cancelledAt",
  DELIVERY_FAILED: "cancelledAt",
};
