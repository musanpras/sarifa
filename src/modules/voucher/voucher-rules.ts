/**
 * Voucher validation (pure). The service layer loads usage numbers inside a
 * row-locked transaction and passes them in, so these checks are atomic there.
 */
import { calculatePricing, type PricingLine, type PricingVoucher } from "@/modules/pricing/calculate-pricing";

export type VoucherLike = {
  code: string;
  outletId: string | null;
  appOnly: boolean;
  type: "PERCENT" | "FIXED";
  value: number;
  maxDiscount: number | null;
  minSubtotal: number;
  startsAt: Date;
  endsAt: Date;
  totalQuota: number | null;
  perUserQuota: number | null;
  orderTypes: ("PICKUP" | "DELIVERY")[];
  categoryIds: string[];
  itemIds: string[];
  dailyBudget: number | null;
  monthlyBudget: number | null;
  allowPayAtPlace: boolean;
  isActive: boolean;
};

export type VoucherContext = {
  now: Date;
  channel: "WEB" | "APP";
  outletId: string;
  orderType: "PICKUP" | "DELIVERY";
  paymentMethod?: "ONLINE" | "PAY_AT_PLACE";
  lines: PricingLine[];
  usage: {
    /** APPLIED redemptions across all users */
    totalUsed: number;
    /** APPLIED redemptions by this phone number */
    userUsed: number;
    /** sum of APPLIED discount amounts today (WIB) */
    spentToday: number;
    /** sum of APPLIED discount amounts this month (WIB) */
    spentThisMonth: number;
  };
};

export type VoucherRejection =
  | "INACTIVE"
  | "APP_ONLY"
  | "WRONG_OUTLET"
  | "NOT_STARTED"
  | "EXPIRED"
  | "ORDER_TYPE"
  | "PAYMENT_METHOD"
  | "MIN_SUBTOTAL"
  | "NOT_ELIGIBLE"
  | "QUOTA_EXHAUSTED"
  | "USER_QUOTA"
  | "DAILY_BUDGET"
  | "MONTHLY_BUDGET";

export type VoucherEvaluation = { ok: true; discount: number; pricingVoucher: PricingVoucher } | { ok: false; reason: VoucherRejection; message: string };

const rupiah = (n: number) => "Rp " + n.toLocaleString("id-ID");

export const APP_ONLY_MESSAGE = "Voucher ini khusus aplikasi Sarifa. Aplikasinya segera hadir, simpan kodenya ya.";

export function toPricingVoucher(v: VoucherLike): PricingVoucher {
  return { type: v.type, value: v.value, maxDiscount: v.maxDiscount, itemIds: v.itemIds, categoryIds: v.categoryIds };
}

function reject(reason: VoucherRejection, message: string): VoucherEvaluation {
  return { ok: false, reason, message };
}

export function evaluateVoucher(v: VoucherLike, ctx: VoucherContext): VoucherEvaluation {
  if (!v.isActive) return reject("INACTIVE", "Voucher tidak aktif.");
  if (v.appOnly && ctx.channel !== "APP") return reject("APP_ONLY", APP_ONLY_MESSAGE);
  if (v.outletId && v.outletId !== ctx.outletId) return reject("WRONG_OUTLET", "Voucher tidak berlaku di outlet ini.");
  if (ctx.now < v.startsAt) return reject("NOT_STARTED", "Voucher belum bisa dipakai.");
  if (ctx.now >= v.endsAt) return reject("EXPIRED", "Voucher sudah berakhir.");
  if (v.orderTypes.length > 0 && !v.orderTypes.includes(ctx.orderType)) {
    return reject("ORDER_TYPE", ctx.orderType === "PICKUP" ? "Voucher ini hanya untuk delivery." : "Voucher ini hanya untuk pickup.");
  }
  if (!v.allowPayAtPlace && ctx.paymentMethod === "PAY_AT_PLACE") {
    return reject("PAYMENT_METHOD", "Voucher ini hanya untuk pembayaran online.");
  }

  const pv = toPricingVoucher(v);
  const pricing = calculatePricing({ lines: ctx.lines, voucher: pv });
  if (pricing.subtotal < v.minSubtotal) {
    return reject("MIN_SUBTOTAL", `Minimum belanja ${rupiah(v.minSubtotal)} untuk voucher ini.`);
  }
  if (pricing.eligibleSubtotal <= 0 || pricing.discount <= 0) {
    return reject("NOT_ELIGIBLE", "Tidak ada menu di keranjang yang berlaku untuk voucher ini.");
  }
  if (v.totalQuota != null && ctx.usage.totalUsed >= v.totalQuota) return reject("QUOTA_EXHAUSTED", "Kuota voucher sudah habis.");
  if (v.perUserQuota != null && ctx.usage.userUsed >= v.perUserQuota) {
    return reject("USER_QUOTA", "Kamu sudah memakai voucher ini sebanyak batas yang berlaku.");
  }
  if (v.dailyBudget != null && ctx.usage.spentToday + pricing.discount > v.dailyBudget) {
    return reject("DAILY_BUDGET", "Kuota promo hari ini sudah habis. Coba lagi besok.");
  }
  if (v.monthlyBudget != null && ctx.usage.spentThisMonth + pricing.discount > v.monthlyBudget) {
    return reject("MONTHLY_BUDGET", "Kuota promo bulan ini sudah habis.");
  }
  return { ok: true, discount: pricing.discount, pricingVoucher: pv };
}

/** Released only while the voucher period is still running (PRD FR-15). */
export function shouldReleaseRedemption(v: Pick<VoucherLike, "endsAt">, now: Date): boolean {
  return now < v.endsAt;
}

export function normalizeVoucherCode(code: string): string {
  return code.trim().toUpperCase().replace(/\s+/g, "");
}
