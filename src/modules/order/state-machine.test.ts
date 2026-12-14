import { describe, expect, it } from "vitest";
import type { OrderStatus } from "@/generated/prisma/enums";
import { assertTransition, canTransition, findRule, timelineFor, TRANSITIONS, TransitionError, type Actor, type TransitionOrder } from "./state-machine";

const ALL: OrderStatus[] = Object.keys(TRANSITIONS) as OrderStatus[];
const ACTORS: Actor[] = ["SYSTEM", "CUSTOMER", "STAFF", "COURIER", "OUTLET_ADMIN", "SUPER_ADMIN"];

function order(over: Partial<TransitionOrder> = {}): TransitionOrder {
  return { status: "PLACED", type: "PICKUP", paymentMethod: "ONLINE", paymentStatus: "PAID", cashReceivedAt: null, ...over };
}

// Every legal edge, per order type, with one actor that may take it.
const LEGAL: [OrderStatus, OrderStatus, "PICKUP" | "DELIVERY" | "BOTH", Actor][] = [
  ["AWAITING_PAYMENT", "PLACED", "BOTH", "SYSTEM"],
  ["AWAITING_PAYMENT", "CANCELLED", "BOTH", "SYSTEM"],
  ["PLACED", "ACCEPTED", "BOTH", "STAFF"],
  ["PLACED", "REJECTED", "BOTH", "STAFF"],
  ["PLACED", "CANCELLED", "BOTH", "CUSTOMER"],
  ["ACCEPTED", "PREPARING", "BOTH", "STAFF"],
  ["ACCEPTED", "CANCELLED", "BOTH", "CUSTOMER"],
  ["PREPARING", "READY_FOR_PICKUP", "PICKUP", "STAFF"],
  ["PREPARING", "COURIER_ASSIGNED", "DELIVERY", "STAFF"],
  ["PREPARING", "CANCELLED", "BOTH", "OUTLET_ADMIN"],
  ["READY_FOR_PICKUP", "COMPLETED", "PICKUP", "STAFF"],
  ["READY_FOR_PICKUP", "NOT_PICKED_UP", "PICKUP", "SYSTEM"],
  ["READY_FOR_PICKUP", "CANCELLED", "PICKUP", "SUPER_ADMIN"],
  ["COURIER_ASSIGNED", "OUT_FOR_DELIVERY", "DELIVERY", "COURIER"],
  ["COURIER_ASSIGNED", "CANCELLED", "DELIVERY", "OUTLET_ADMIN"],
  ["OUT_FOR_DELIVERY", "COMPLETED", "DELIVERY", "COURIER"],
  ["OUT_FOR_DELIVERY", "DELIVERY_FAILED", "DELIVERY", "COURIER"],
];

describe("order state machine", () => {
  it.each(LEGAL)("allows %s -> %s (%s) by %s", (from, to, t, actor) => {
    const types = t === "BOTH" ? (["PICKUP", "DELIVERY"] as const) : ([t] as const);
    for (const type of types) {
      const o = order({ status: from, type, paymentMethod: "ONLINE", paymentStatus: "PAID", cashReceivedAt: new Date() });
      expect(() => assertTransition(o, to, actor)).not.toThrow();
    }
  });

  it("rejects every transition that is not in the legal list, for every type", () => {
    const legal = new Set(LEGAL.flatMap(([f, to, t]) => (t === "BOTH" ? [`${f}>${to}>PICKUP`, `${f}>${to}>DELIVERY`] : [`${f}>${to}>${t}`])));
    for (const from of ALL) {
      for (const to of ALL) {
        for (const type of ["PICKUP", "DELIVERY"] as const) {
          if (legal.has(`${from}>${to}>${type}`)) continue;
          expect(findRule(from, to, type), `${from} -> ${to} (${type})`).toBeUndefined();
          expect(() => assertTransition(order({ status: from, type }), to, "SUPER_ADMIN")).toThrow(TransitionError);
        }
      }
    }
  });

  it("terminal statuses have no outgoing transitions", () => {
    for (const s of ["COMPLETED", "CANCELLED", "REJECTED", "NOT_PICKED_UP", "DELIVERY_FAILED"] as OrderStatus[]) {
      expect(TRANSITIONS[s]).toHaveLength(0);
    }
  });

  it("only the system can mark an order as paid (AWAITING_PAYMENT -> PLACED)", () => {
    for (const actor of ACTORS) {
      expect(canTransition(order({ status: "AWAITING_PAYMENT" }), "PLACED", actor)).toBe(actor === "SYSTEM");
    }
  });

  it("customers cannot cancel once preparing", () => {
    expect(canTransition(order({ status: "PREPARING" }), "CANCELLED", "CUSTOMER")).toBe(false);
    expect(canTransition(order({ status: "ACCEPTED" }), "CANCELLED", "CUSTOMER")).toBe(true);
  });

  it("couriers cannot accept or reject orders, staff cannot deliver", () => {
    expect(canTransition(order(), "ACCEPTED", "COURIER")).toBe(false);
    expect(canTransition(order(), "REJECTED", "CUSTOMER")).toBe(false);
    expect(canTransition(order({ status: "COURIER_ASSIGNED", type: "DELIVERY" }), "OUT_FOR_DELIVERY", "STAFF")).toBe(false);
  });

  it("system can cancel a placed order that the outlet did not answer", () => {
    expect(canTransition(order(), "CANCELLED", "SYSTEM")).toBe(true);
    expect(canTransition(order({ status: "ACCEPTED" }), "CANCELLED", "SYSTEM")).toBe(false);
  });

  it("blocks completing a cash-on-delivery order until cash is received", () => {
    const o = order({ status: "OUT_FOR_DELIVERY", type: "DELIVERY", paymentMethod: "PAY_AT_PLACE", paymentStatus: "UNPAID" });
    expect(() => assertTransition(o, "COMPLETED", "COURIER")).toThrow(/tunai diterima/);
    expect(() => assertTransition({ ...o, cashReceivedAt: new Date(), paymentStatus: "PAID" }, "COMPLETED", "COURIER")).not.toThrow();
  });

  it("blocks completing an unpaid pickup", () => {
    const o = order({ status: "READY_FOR_PICKUP", paymentMethod: "PAY_AT_PLACE", paymentStatus: "UNPAID" });
    expect(() => assertTransition(o, "COMPLETED", "STAFF")).toThrow(/Konfirmasi pembayaran/);
  });

  it("reports the error kind", () => {
    try {
      assertTransition(order(), "ACCEPTED", "CUSTOMER");
    } catch (e) {
      expect((e as TransitionError).code).toBe("NOT_ALLOWED");
    }
  });
});

describe("timelineFor", () => {
  it("builds the pickup timeline for online payment", () => {
    expect(timelineFor("PICKUP", "ONLINE")).toEqual(["AWAITING_PAYMENT", "PLACED", "ACCEPTED", "PREPARING", "READY_FOR_PICKUP", "COMPLETED"]);
  });
  it("skips payment for bayar di tempat delivery", () => {
    expect(timelineFor("DELIVERY", "PAY_AT_PLACE")).toEqual(["PLACED", "ACCEPTED", "PREPARING", "COURIER_ASSIGNED", "OUT_FOR_DELIVERY", "COMPLETED"]);
  });
});
