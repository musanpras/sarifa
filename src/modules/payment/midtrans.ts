import "server-only";
import { createHash } from "node:crypto";
import { env } from "@/lib/env";
import { safeEqual } from "@/lib/crypto";
import { logger } from "@/lib/logger";

export function isMidtransConfigured(): boolean {
  return Boolean(env().MIDTRANS_SERVER_KEY);
}

function urls() {
  const prod = env().MIDTRANS_IS_PRODUCTION;
  return {
    snap: prod ? "https://app.midtrans.com/snap/v1/transactions" : "https://app.sandbox.midtrans.com/snap/v1/transactions",
    core: prod ? "https://api.midtrans.com/v2" : "https://api.sandbox.midtrans.com/v2",
  };
}

function authHeader(serverKey = env().MIDTRANS_SERVER_KEY) {
  return "Basic " + Buffer.from(`${serverKey}:`).toString("base64");
}

/** SHA512(order_id + status_code + gross_amount + server_key), as documented by Midtrans. */
export function midtransSignature(orderId: string, statusCode: string, grossAmount: string, serverKey: string): string {
  return createHash("sha512")
    .update(orderId + statusCode + grossAmount + serverKey)
    .digest("hex");
}

export function verifyMidtransSignature(n: { order_id?: string; status_code?: string; gross_amount?: string; signature_key?: string }, serverKey = env().MIDTRANS_SERVER_KEY): boolean {
  if (!serverKey || !n.order_id || !n.status_code || !n.gross_amount || !n.signature_key) return false;
  return safeEqual(midtransSignature(n.order_id, n.status_code, n.gross_amount, serverKey), n.signature_key);
}

export const ENABLED_PAYMENTS = {
  QRIS_EWALLET: ["other_qris", "gopay", "shopeepay"],
  VA: ["bca_va", "bni_va", "bri_va", "permata_va", "cimb_va", "echannel", "other_va"],
} as const;

export type SnapItem = { id: string; name: string; price: number; quantity: number };

export type SnapRequest = {
  orderCode: string;
  grossAmount: number;
  items: SnapItem[];
  customer: { name: string; phone: string | null };
  channel: keyof typeof ENABLED_PAYMENTS;
  expiryMinutes: number;
  finishUrl: string;
};

/**
 * Item lines must add up to gross_amount exactly or Midtrans rejects the charge.
 * If rounding ever makes them disagree, fall back to a single summary line.
 */
export function reconcileItems(items: SnapItem[], grossAmount: number, orderCode: string): SnapItem[] {
  const sum = items.reduce((s, i) => s + i.price * i.quantity, 0);
  if (sum === grossAmount && items.every((i) => Number.isInteger(i.price))) return items.map((i) => ({ ...i, name: i.name.slice(0, 50) }));
  return [{ id: "ORDER", name: `Pesanan ${orderCode}`, price: grossAmount, quantity: 1 }];
}

export async function createSnapTransaction(req: SnapRequest): Promise<{ token: string; redirectUrl: string }> {
  const body = {
    transaction_details: { order_id: req.orderCode, gross_amount: req.grossAmount },
    item_details: reconcileItems(req.items, req.grossAmount, req.orderCode),
    customer_details: { first_name: req.customer.name.slice(0, 50), phone: req.customer.phone ?? undefined },
    enabled_payments: ENABLED_PAYMENTS[req.channel],
    expiry: { unit: "minute", duration: req.expiryMinutes },
    callbacks: { finish: req.finishUrl },
  };
  const res = await fetch(urls().snap, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json", Authorization: authHeader() },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  const data = (await res.json().catch(() => ({}))) as { token?: string; redirect_url?: string; error_messages?: string[] };
  if (!res.ok || !data.token || !data.redirect_url) {
    logger.error("midtrans snap failed", { status: res.status, errors: data.error_messages });
    throw new Error("Midtrans Snap gagal");
  }
  return { token: data.token, redirectUrl: data.redirect_url };
}

export type MidtransStatus = {
  order_id?: string;
  transaction_id?: string;
  transaction_status?: string;
  fraud_status?: string;
  status_code?: string;
  gross_amount?: string;
  payment_type?: string;
  signature_key?: string;
};

/** Status API (GET /v2/{order_id}/status). Returns null when the transaction is unknown or the call fails. */
export async function getTransactionStatus(orderCode: string): Promise<MidtransStatus | null> {
  if (!isMidtransConfigured()) return null;
  try {
    const res = await fetch(`${urls().core}/${encodeURIComponent(orderCode)}/status`, {
      headers: { Accept: "application/json", Authorization: authHeader() },
      signal: AbortSignal.timeout(5000),
    });
    const data = (await res.json()) as MidtransStatus;
    if (!data.transaction_status) return null;
    return data;
  } catch (err) {
    logger.warn("midtrans status failed", { orderCode, err });
    return null;
  }
}

/** Best effort: stop a pending payment when the order is cancelled. */
export async function expireTransaction(orderCode: string): Promise<void> {
  if (!isMidtransConfigured()) return;
  try {
    await fetch(`${urls().core}/${encodeURIComponent(orderCode)}/expire`, {
      method: "POST",
      headers: { Accept: "application/json", Authorization: authHeader() },
      signal: AbortSignal.timeout(5000),
    });
  } catch (err) {
    logger.warn("midtrans expire failed", { orderCode, err });
  }
}

export type PaymentOutcome = "PAID" | "PENDING" | "FAILED" | "EXPIRED" | "REFUNDED" | "IGNORE";

/** Map a Midtrans transaction_status (+fraud_status) to what it means for us. */
export function classifyStatus(transactionStatus?: string, fraudStatus?: string): PaymentOutcome {
  switch (transactionStatus) {
    case "settlement":
      return "PAID";
    case "capture":
      return fraudStatus === "accept" || !fraudStatus ? "PAID" : fraudStatus === "challenge" ? "PENDING" : "FAILED";
    case "pending":
      return "PENDING";
    case "expire":
      return "EXPIRED";
    case "cancel":
    case "deny":
    case "failure":
      return "FAILED";
    case "refund":
    case "partial_refund":
      return "REFUNDED";
    default:
      return "IGNORE";
  }
}
