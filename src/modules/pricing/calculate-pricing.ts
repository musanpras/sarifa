/**
 * Pricing engine (pure). Order of calculation, from the PRD:
 *   subtotal (online price + add-ons) -> voucher discount -> tax & service fee
 *   -> delivery fee -> delivery subsidy -> total, all in whole rupiah.
 * Every caller (cart quote, checkout, Midtrans charge) goes through this function,
 * so the total shown to the customer is the total charged by the gateway.
 */

export type PricingLine = {
  itemId: string;
  categoryId: string;
  /** online base price + sum of chosen add-on prices, per unit */
  unitPrice: number;
  qty: number;
};

export type PricingVoucher = {
  type: "PERCENT" | "FIXED";
  /** percent (0-100) for PERCENT, rupiah for FIXED */
  value: number;
  maxDiscount?: number | null;
  /** when non-empty, only matching lines count toward the discount base */
  itemIds?: string[];
  categoryIds?: string[];
};

export type PricingInput = {
  lines: PricingLine[];
  voucher?: PricingVoucher | null;
  taxPercent?: number;
  serviceFee?: number;
  deliveryFee?: number;
  /** maximum delivery subsidy available for this order (0 on web) */
  deliverySubsidyMax?: number;
};

export type PricingResult = {
  subtotal: number;
  /** subtotal of lines the voucher applies to */
  eligibleSubtotal: number;
  discount: number;
  tax: number;
  serviceFee: number;
  deliveryFee: number;
  deliverySubsidy: number;
  total: number;
};

const toRupiah = (n: number) => Math.round(n);
const nonNegInt = (n: number | undefined | null) => Math.max(0, toRupiah(n ?? 0));

export function lineTotal(line: Pick<PricingLine, "unitPrice" | "qty">): number {
  return nonNegInt(line.unitPrice) * Math.max(0, Math.floor(line.qty));
}

export function isLineEligible(line: PricingLine, voucher: PricingVoucher): boolean {
  const items = voucher.itemIds ?? [];
  const cats = voucher.categoryIds ?? [];
  if (items.length === 0 && cats.length === 0) return true;
  return items.includes(line.itemId) || cats.includes(line.categoryId);
}

/** Discount from a voucher on a given eligible subtotal, before any budget checks. */
export function voucherDiscount(voucher: PricingVoucher, eligibleSubtotal: number): number {
  if (eligibleSubtotal <= 0) return 0;
  let d = voucher.type === "PERCENT" ? toRupiah((eligibleSubtotal * Math.min(Math.max(voucher.value, 0), 100)) / 100) : nonNegInt(voucher.value);
  if (voucher.maxDiscount != null && voucher.maxDiscount >= 0) d = Math.min(d, voucher.maxDiscount);
  return Math.min(d, eligibleSubtotal);
}

export function calculatePricing(input: PricingInput): PricingResult {
  const subtotal = input.lines.reduce((sum, l) => sum + lineTotal(l), 0);

  let eligibleSubtotal = 0;
  let discount = 0;
  if (input.voucher) {
    const v = input.voucher;
    eligibleSubtotal = input.lines.filter((l) => isLineEligible(l, v)).reduce((s, l) => s + lineTotal(l), 0);
    discount = voucherDiscount(v, eligibleSubtotal);
  }

  const afterDiscount = subtotal - discount;
  const taxPercent = Math.max(0, input.taxPercent ?? 0);
  const tax = toRupiah((afterDiscount * taxPercent) / 100);
  const serviceFee = subtotal > 0 ? nonNegInt(input.serviceFee) : 0;
  const deliveryFee = nonNegInt(input.deliveryFee);
  const deliverySubsidy = Math.min(deliveryFee, nonNegInt(input.deliverySubsidyMax));

  const total = Math.max(0, afterDiscount + tax + serviceFee + deliveryFee - deliverySubsidy);

  return { subtotal, eligibleSubtotal, discount, tax, serviceFee, deliveryFee, deliverySubsidy, total };
}
