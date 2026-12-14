import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { createOrder } from "@/modules/order/order.service";
import { midtransSignature } from "./midtrans";
import { handleMidtransWebhook } from "./webhook.service";
import { key, resetDb, seedBasics } from "../../../test/db-helpers";

const KEY = "SB-Mid-server-TEST";
let s: Awaited<ReturnType<typeof seedBasics>>;

async function onlineOrder(over: { voucher?: boolean } = {}) {
  // Create through the service as pay-at-place, then turn it into an online order awaiting payment.
  const r = await createOrder(
    {
      idempotencyKey: key(),
      lines: [{ itemId: s.nasi.id, choiceIds: [], qty: 2, note: "" }],
      type: "PICKUP",
      paymentMethod: "PAY_AT_PLACE",
      notes: "",
      guestName: "Sari",
      expectedTotal: over.voucher ? 45000 : 50000,
      voucherCode: over.voucher ? "HEMAT" : null,
      acceptTerms: true,
      marketingConsent: false,
    },
    { user: null, guestPhone: "6282222222222" },
  );
  return db.order.update({
    where: { code: r.code },
    data: {
      status: "AWAITING_PAYMENT",
      paymentMethod: "ONLINE",
      onlineChannel: "QRIS_EWALLET",
      paymentStatus: "PENDING",
      placedAt: null,
      acceptDueAt: null,
      paymentDueAt: new Date(Date.now() + 15 * 60_000),
    },
  });
}

function notification(code: string, status: string, amount: number, extra: Record<string, string> = {}) {
  const n = {
    order_id: code,
    status_code: status === "settlement" ? "200" : status === "pending" ? "201" : "202",
    gross_amount: `${amount}.00`,
    transaction_status: status,
    transaction_id: `tx-${code}`,
    payment_type: "qris",
    ...extra,
  };
  return { ...n, signature_key: midtransSignature(n.order_id, n.status_code, n.gross_amount, KEY) };
}

beforeEach(async () => {
  await resetDb();
  s = await seedBasics();
});

describe("Midtrans webhook", () => {
  it("rejects an invalid signature and changes nothing", async () => {
    const o = await onlineOrder();
    const n = { ...notification(o.code, "settlement", o.total), signature_key: "f".repeat(128) };
    await expect(handleMidtransWebhook(n)).rejects.toMatchObject({ status: 401 });
    expect((await db.order.findUniqueOrThrow({ where: { id: o.id } })).status).toBe("AWAITING_PAYMENT");
  });

  it("rejects a forged amount (signature covers gross_amount)", async () => {
    const o = await onlineOrder();
    const good = notification(o.code, "settlement", o.total);
    await expect(handleMidtransWebhook({ ...good, gross_amount: "1.00" })).rejects.toMatchObject({ status: 401 });
  });

  it("settlement marks the order paid and sends it to the outlet", async () => {
    const o = await onlineOrder();
    const r = await handleMidtransWebhook(notification(o.code, "settlement", o.total));
    expect(r.result).toBe("applied");
    const after = await db.order.findUniqueOrThrow({ where: { id: o.id } });
    expect(after).toMatchObject({ status: "PLACED", paymentStatus: "PAID" });
    expect(after.acceptDueAt).toBeTruthy();
  });

  it("is idempotent: replays and concurrent duplicates apply once", async () => {
    const o = await onlineOrder();
    const n = notification(o.code, "settlement", o.total);
    const results = await Promise.all([handleMidtransWebhook(n), handleMidtransWebhook(n), handleMidtransWebhook(n)]);
    expect(results.filter((r) => r.result === "applied")).toHaveLength(1);
    expect((await handleMidtransWebhook(n)).result).toBe("duplicate");
    expect(await db.orderEvent.count({ where: { orderId: o.id, fromStatus: "AWAITING_PAYMENT", toStatus: "PLACED" } })).toBe(1);
  });

  it("capture with fraud challenge stays pending", async () => {
    const o = await onlineOrder();
    await handleMidtransWebhook(notification(o.code, "capture", o.total, { fraud_status: "challenge" }));
    expect((await db.order.findUniqueOrThrow({ where: { id: o.id } })).status).toBe("AWAITING_PAYMENT");
  });

  it("expire cancels the order and releases the voucher", async () => {
    await db.voucher.create({ data: { code: "HEMAT", type: "FIXED", value: 5000, startsAt: new Date(Date.now() - 1000), endsAt: new Date(Date.now() + 86400_000) } });
    const o = await onlineOrder({ voucher: true });
    await handleMidtransWebhook(notification(o.code, "expire", o.total));
    expect(await db.order.findUniqueOrThrow({ where: { id: o.id } })).toMatchObject({ status: "CANCELLED", paymentStatus: "EXPIRED" });
    expect((await db.voucherRedemption.findFirstOrThrow()).status).toBe("RELEASED");
  });

  it("deny and cancel also cancel the order", async () => {
    const o = await onlineOrder();
    await handleMidtransWebhook(notification(o.code, "deny", o.total));
    expect(await db.order.findUniqueOrThrow({ where: { id: o.id } })).toMatchObject({ status: "CANCELLED", paymentStatus: "FAILED" });
  });

  it("payment after cancellation is flagged for refund and audited", async () => {
    const o = await onlineOrder();
    await handleMidtransWebhook(notification(o.code, "expire", o.total));
    const r = await handleMidtransWebhook(notification(o.code, "settlement", o.total));
    expect(r.result).toBe("refund_required");
    expect(await db.order.findUniqueOrThrow({ where: { id: o.id } })).toMatchObject({ status: "CANCELLED", paymentStatus: "REFUND_REQUIRED" });
    expect(await db.auditLog.count({ where: { action: "payment.paid_after_cancel" } })).toBe(1);
  });

  it("ignores a settlement whose amount differs from the order total", async () => {
    const o = await onlineOrder();
    const r = await handleMidtransWebhook(notification(o.code, "settlement", o.total + 1000));
    expect(r.result).toBe("ignored");
    expect((await db.order.findUniqueOrThrow({ where: { id: o.id } })).status).toBe("AWAITING_PAYMENT");
  });

  it("ignores unknown orders", async () => {
    expect((await handleMidtransWebhook(notification("SRF-000000-XXXX", "settlement", 1000))).result).toBe("ignored");
  });
});
