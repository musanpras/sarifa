import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { notifyCustomer, notifyOwner } from "@/modules/messaging/notify";
import { toNotify, transition } from "@/modules/order/order.service";
import { classifyStatus, verifyMidtransSignature, type MidtransStatus } from "./midtrans";

export type WebhookResult = { result: "applied" | "duplicate" | "ignored" | "refund_required"; detail?: string };

/** Entry point for POST /api/payments/midtrans/webhook. Signature is checked before anything else. */
export async function handleMidtransWebhook(payload: MidtransStatus): Promise<WebhookResult> {
  if (!verifyMidtransSignature(payload)) {
    logger.warn("midtrans webhook rejected: bad signature", { orderId: payload.order_id });
    throw new AppError("Invalid signature", 401, "BAD_SIGNATURE");
  }
  return applyPaymentNotification(payload, { source: "webhook" });
}

function sanitize(p: MidtransStatus): Prisma.InputJsonValue {
  const { signature_key: _s, ...rest } = p as Record<string, unknown>;
  return rest as Prisma.InputJsonValue;
}

/**
 * Apply a trusted Midtrans status (from a verified webhook or the status API).
 * Idempotent: replays are recorded once and status changes are guarded by the state machine.
 */
export async function applyPaymentNotification(p: MidtransStatus, meta: { source: "webhook" | "status-api" }): Promise<WebhookResult> {
  const code = p.order_id ?? "";
  const outcome = classifyStatus(p.transaction_status, p.fraud_status);
  const dedupeKey = `midtrans:${p.transaction_id ?? code}:${p.transaction_status}:${p.fraud_status ?? ""}`;

  const seen = await db.paymentNotification.findUnique({ where: { dedupeKey } });
  if (seen) return { result: "duplicate" };

  const order = await db.order.findUnique({ where: { code } });
  if (!order) {
    logger.warn("midtrans notification for unknown order", { code });
    return { result: "ignored", detail: "unknown order" };
  }

  const amount = Math.round(Number(p.gross_amount));
  if (outcome === "PAID" && amount !== order.total) {
    logger.error("midtrans amount mismatch", { code, amount, total: order.total });
    await db.auditLog.create({ data: { action: "payment.amount_mismatch", entity: "Order", entityId: order.id, after: { amount, total: order.total } } });
    await notifyOwner(`Nominal pembayaran ${code} (${amount}) tidak sama dengan total pesanan (${order.total}). Periksa di dashboard Midtrans.`);
    return { result: "ignored", detail: "amount mismatch" };
  }

  // Keep the payment record in step with the gateway.
  const paymentStatus = outcome === "PAID" ? "PAID" : outcome === "PENDING" ? "PENDING" : outcome === "EXPIRED" ? "EXPIRED" : outcome === "FAILED" ? "FAILED" : undefined;
  if (paymentStatus) {
    await db.payment.updateMany({
      where: { orderId: order.id, provider: "midtrans" },
      data: { status: paymentStatus, providerRef: p.transaction_id ?? null, method: p.payment_type ?? null, rawPayload: sanitize(p) },
    });
  }

  let result: WebhookResult = { result: "ignored" };
  const now = new Date();

  if (outcome === "PAID") {
    if (order.status === "AWAITING_PAYMENT") {
      try {
        const placed = await transition(order.id, "PLACED", { actor: "SYSTEM" }, { now, note: `Pembayaran ${p.payment_type ?? "online"} diterima`, data: { paymentStatus: "PAID", paidAt: now } });
        await notifyCustomer(toNotify(placed), { kind: "PAID" });
        result = { result: "applied" };
      } catch (err) {
        // A concurrent delivery of the same notification won the race.
        if (err instanceof AppError && (err.code === "STALE" || err.code === "INVALID_TRANSITION")) return { result: "duplicate" };
        throw err;
      }
    } else if (order.paymentStatus === "PAID" || order.paymentStatus === "REFUND_REQUIRED" || order.paymentStatus === "REFUNDED" || order.paymentStatus === "PARTIALLY_REFUNDED") {
      result = { result: "duplicate" };
    } else {
      // Paid after the order was cancelled/expired: money must go back (FR-18).
      await db.order.update({ where: { id: order.id }, data: { paymentStatus: "REFUND_REQUIRED", paidAt: now } });
      await db.orderEvent.create({ data: { orderId: order.id, fromStatus: order.status, toStatus: order.status, note: "Pembayaran masuk setelah pesanan batal: perlu refund" } });
      await db.auditLog.create({ data: { action: "payment.paid_after_cancel", entity: "Order", entityId: order.id, after: { amount, source: meta.source } } });
      await notifyOwner(`Pembayaran ${order.code} sebesar Rp ${amount.toLocaleString("id-ID")} masuk setelah pesanan dibatalkan. Lakukan refund di dashboard Midtrans lalu tandai di admin.`);
      result = { result: "refund_required" };
    }
  } else if ((outcome === "EXPIRED" || outcome === "FAILED") && order.status === "AWAITING_PAYMENT") {
    const reason = outcome === "EXPIRED" ? "Batas waktu pembayaran habis" : "Pembayaran dibatalkan atau ditolak";
    await transition(order.id, "CANCELLED", { actor: "SYSTEM" }, { now, note: reason, data: { cancelReason: reason, paymentStatus: outcome === "EXPIRED" ? "EXPIRED" : "FAILED" } });
    result = { result: "applied" };
  }

  await db.paymentNotification
    .create({ data: { provider: "midtrans", dedupeKey, orderCode: code, status: `${p.transaction_status}${p.fraud_status ? "/" + p.fraud_status : ""}` } })
    .catch(() => undefined); // a concurrent replay already recorded it
  logger.info("midtrans notification processed", { code, status: p.transaction_status, result: result.result, source: meta.source });
  return result;
}
