import "server-only";
import { db, type Tx } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { wibDateKey, wibDayRange, wibMonthRange } from "@/lib/time";
import type { PricingLine } from "@/modules/pricing/calculate-pricing";
import { evaluateVoucher, normalizeVoucherCode, shouldReleaseRedemption, type VoucherContext, type VoucherEvaluation, type VoucherLike } from "./voucher-rules";

type Client = Tx | typeof db;

export async function loadUsage(client: Client, voucherId: string, phone: string, now: Date): Promise<VoucherContext["usage"]> {
  const today = wibDayRange(wibDateKey(now));
  const month = wibMonthRange(now);
  const applied = { voucherId, status: "APPLIED" as const };
  const [totalUsed, userUsed, day, mon] = await Promise.all([
    client.voucherRedemption.count({ where: applied }),
    client.voucherRedemption.count({ where: { ...applied, phone } }),
    client.voucherRedemption.aggregate({ where: { ...applied, createdAt: { gte: today.start, lt: today.end } }, _sum: { amount: true } }),
    client.voucherRedemption.aggregate({ where: { ...applied, createdAt: { gte: month.start, lt: month.end } }, _sum: { amount: true } }),
  ]);
  return { totalUsed, userUsed, spentToday: day._sum.amount ?? 0, spentThisMonth: mon._sum.amount ?? 0 };
}

export type VoucherRequest = {
  code: string;
  outletId: string;
  channel: "WEB" | "APP";
  orderType: "PICKUP" | "DELIVERY";
  paymentMethod?: "ONLINE" | "PAY_AT_PLACE";
  lines: PricingLine[];
  /** the customer's verified phone; quota per user is counted per phone (covers guests too) */
  phone: string | null;
  now?: Date;
};

/** Read-only check for the cart/checkout preview. Not a reservation. */
export async function previewVoucher(req: VoucherRequest): Promise<VoucherEvaluation & { voucher?: VoucherLike & { id: string } }> {
  const now = req.now ?? new Date();
  const voucher = await db.voucher.findUnique({ where: { code: normalizeVoucherCode(req.code) } });
  if (!voucher) return { ok: false, reason: "INACTIVE", message: "Kode voucher tidak ditemukan." };
  const usage = await loadUsage(db, voucher.id, req.phone ?? "__anonymous__", now);
  const r = evaluateVoucher(voucher, { now, channel: req.channel, outletId: req.outletId, orderType: req.orderType, paymentMethod: req.paymentMethod, lines: req.lines, usage });
  return { ...r, voucher };
}

/**
 * Lock the voucher row, re-check every rule with fresh usage numbers and return the
 * discount. Must run inside the order-creation transaction; the caller inserts the
 * redemption in the same transaction, so quota and budgets can never be exceeded
 * even when two customers check out at the same moment.
 */
export async function lockAndEvaluate(tx: Tx, req: VoucherRequest & { phone: string }) {
  const now = req.now ?? new Date();
  const code = normalizeVoucherCode(req.code);
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "Voucher" WHERE "code" = ${code} FOR UPDATE`;
  if (rows.length === 0) throw new AppError("Kode voucher tidak ditemukan.", 422, "VOUCHER_INVALID");
  const voucher = await tx.voucher.findUniqueOrThrow({ where: { id: rows[0].id } });
  const usage = await loadUsage(tx, voucher.id, req.phone, now);
  const r = evaluateVoucher(voucher, { now, channel: req.channel, outletId: req.outletId, orderType: req.orderType, paymentMethod: req.paymentMethod, lines: req.lines, usage });
  if (!r.ok) throw new AppError(r.message, 422, `VOUCHER_${r.reason}`);
  return { voucher, evaluation: r };
}

/** Give the voucher back after cancellation or full refund, if its period is still running (FR-15). */
export async function releaseVoucherForOrder(tx: Tx, orderId: string, now = new Date()): Promise<number> {
  const redemptions = await tx.voucherRedemption.findMany({ where: { orderId, status: "APPLIED" }, include: { voucher: { select: { endsAt: true } } } });
  let released = 0;
  for (const r of redemptions) {
    if (!shouldReleaseRedemption(r.voucher, now)) continue;
    await tx.voucherRedemption.update({ where: { id: r.id }, data: { status: "RELEASED", releasedAt: now } });
    released++;
  }
  return released;
}
