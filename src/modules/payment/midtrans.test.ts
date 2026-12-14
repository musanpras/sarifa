import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { classifyStatus, midtransSignature, reconcileItems, verifyMidtransSignature } from "./midtrans";

const KEY = "SB-Mid-server-TEST";

describe("Midtrans signature", () => {
  const n = { order_id: "SRF-261214-ABCD", status_code: "200", gross_amount: "58000.00" };
  const good = createHash("sha512")
    .update(n.order_id + n.status_code + n.gross_amount + KEY)
    .digest("hex");

  it("computes SHA512(order_id + status_code + gross_amount + server key)", () => {
    expect(midtransSignature(n.order_id, n.status_code, n.gross_amount, KEY)).toBe(good);
  });
  it("accepts a valid signature", () => {
    expect(verifyMidtransSignature({ ...n, signature_key: good }, KEY)).toBe(true);
  });
  it("rejects a tampered amount or wrong key", () => {
    expect(verifyMidtransSignature({ ...n, gross_amount: "1.00", signature_key: good }, KEY)).toBe(false);
    expect(verifyMidtransSignature({ ...n, signature_key: good }, "other")).toBe(false);
  });
  it("rejects missing fields or an unconfigured key", () => {
    expect(verifyMidtransSignature({ ...n }, KEY)).toBe(false);
    expect(verifyMidtransSignature({ ...n, signature_key: good }, "")).toBe(false);
  });
});

describe("classifyStatus", () => {
  it.each([
    ["settlement", undefined, "PAID"],
    ["capture", "accept", "PAID"],
    ["capture", "challenge", "PENDING"],
    ["capture", "deny", "FAILED"],
    ["pending", undefined, "PENDING"],
    ["expire", undefined, "EXPIRED"],
    ["cancel", undefined, "FAILED"],
    ["deny", undefined, "FAILED"],
    ["refund", undefined, "REFUNDED"],
    ["authorize", undefined, "IGNORE"],
  ])("%s/%s -> %s", (s, f, out) => {
    expect(classifyStatus(s, f)).toBe(out);
  });
});

describe("reconcileItems", () => {
  it("keeps itemized lines when they sum to the gross amount", () => {
    const items = [
      { id: "a", name: "Nasi", price: 25000, quantity: 2 },
      { id: "disc", name: "Diskon", price: -5000, quantity: 1 },
    ];
    expect(reconcileItems(items, 45000, "X")).toHaveLength(2);
  });
  it("falls back to one line when they do not", () => {
    expect(reconcileItems([{ id: "a", name: "Nasi", price: 25000, quantity: 1 }], 26000, "SRF-1")).toEqual([{ id: "ORDER", name: "Pesanan SRF-1", price: 26000, quantity: 1 }]);
  });
});
