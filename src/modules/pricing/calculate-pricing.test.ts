import { describe, expect, it } from "vitest";
import { calculatePricing, isLineEligible, lineTotal, voucherDiscount } from "./calculate-pricing";

const nasi = { itemId: "nasi", categoryId: "makanan", unitPrice: 25000, qty: 2 };
const teh = { itemId: "teh", categoryId: "minuman", unitPrice: 8000, qty: 1 };

describe("calculatePricing", () => {
  it("sums online price times quantity into the subtotal", () => {
    const r = calculatePricing({ lines: [nasi, teh] });
    expect(r.subtotal).toBe(58000);
    expect(r.total).toBe(58000);
    expect(r.discount).toBe(0);
  });

  it("returns zero for an empty cart and does not charge the service fee", () => {
    const r = calculatePricing({ lines: [], serviceFee: 2000 });
    expect(r).toMatchObject({ subtotal: 0, serviceFee: 0, total: 0 });
  });

  it("applies a percent voucher capped by maxDiscount", () => {
    const r = calculatePricing({ lines: [nasi, teh], voucher: { type: "PERCENT", value: 30, maxDiscount: 10000 } });
    expect(r.discount).toBe(10000);
    expect(r.total).toBe(48000);
  });

  it("applies a percent voucher below the cap", () => {
    const r = calculatePricing({ lines: [teh], voucher: { type: "PERCENT", value: 10, maxDiscount: 10000 } });
    expect(r.discount).toBe(800);
    expect(r.total).toBe(7200);
  });

  it("never discounts more than the eligible subtotal", () => {
    const r = calculatePricing({ lines: [teh], voucher: { type: "FIXED", value: 50000 } });
    expect(r.discount).toBe(8000);
    expect(r.total).toBe(0);
  });

  it("limits the discount base to eligible categories", () => {
    const r = calculatePricing({
      lines: [nasi, teh],
      voucher: { type: "PERCENT", value: 50, categoryIds: ["minuman"] },
    });
    expect(r.eligibleSubtotal).toBe(8000);
    expect(r.discount).toBe(4000);
  });

  it("limits the discount base to eligible items", () => {
    const r = calculatePricing({ lines: [nasi, teh], voucher: { type: "FIXED", value: 5000, itemIds: ["nasi"] } });
    expect(r.eligibleSubtotal).toBe(50000);
    expect(r.discount).toBe(5000);
  });

  it("gives no discount when no line is eligible", () => {
    const r = calculatePricing({ lines: [teh], voucher: { type: "FIXED", value: 5000, itemIds: ["nasi"] } });
    expect(r.discount).toBe(0);
    expect(r.total).toBe(8000);
  });

  it("computes tax after the discount and adds the service fee", () => {
    const r = calculatePricing({
      lines: [nasi],
      voucher: { type: "FIXED", value: 10000 },
      taxPercent: 10,
      serviceFee: 2000,
    });
    // (50000 - 10000) * 10% = 4000
    expect(r.tax).toBe(4000);
    expect(r.total).toBe(40000 + 4000 + 2000);
  });

  it("rounds tax to whole rupiah", () => {
    const r = calculatePricing({ lines: [{ ...teh, unitPrice: 8333 }], taxPercent: 10 });
    expect(r.tax).toBe(833);
    expect(Number.isInteger(r.total)).toBe(true);
  });

  it("rounds a fractional percent discount to whole rupiah", () => {
    const r = calculatePricing({ lines: [{ ...teh, unitPrice: 9999 }], voucher: { type: "PERCENT", value: 15 } });
    expect(r.discount).toBe(1500);
  });

  it("adds the delivery fee and subtracts the subsidy, never below zero fee", () => {
    const r = calculatePricing({ lines: [nasi], deliveryFee: 12000, deliverySubsidyMax: 10000 });
    expect(r.deliveryFee).toBe(12000);
    expect(r.deliverySubsidy).toBe(10000);
    expect(r.total).toBe(52000);
  });

  it("caps the subsidy at the delivery fee", () => {
    const r = calculatePricing({ lines: [nasi], deliveryFee: 4000, deliverySubsidyMax: 10000 });
    expect(r.deliverySubsidy).toBe(4000);
    expect(r.total).toBe(50000);
  });

  it("follows the full PRD order on one order", () => {
    const r = calculatePricing({
      lines: [nasi, teh],
      voucher: { type: "PERCENT", value: 20, maxDiscount: 20000 },
      taxPercent: 10,
      serviceFee: 1000,
      deliveryFee: 6000,
      deliverySubsidyMax: 5000,
    });
    expect(r).toEqual({
      subtotal: 58000,
      eligibleSubtotal: 58000,
      discount: 11600,
      tax: 4640,
      serviceFee: 1000,
      deliveryFee: 6000,
      deliverySubsidy: 5000,
      total: 58000 - 11600 + 4640 + 1000 + 6000 - 5000,
    });
  });

  it("treats negative inputs as zero", () => {
    const r = calculatePricing({ lines: [nasi], serviceFee: -500, deliveryFee: -1, taxPercent: -5 });
    expect(r.total).toBe(50000);
  });
});

describe("helpers", () => {
  it("lineTotal floors fractional quantity and ignores negatives", () => {
    expect(lineTotal({ unitPrice: 1000, qty: 2.7 })).toBe(2000);
    expect(lineTotal({ unitPrice: 1000, qty: -1 })).toBe(0);
  });

  it("isLineEligible is true when the voucher has no scope", () => {
    expect(isLineEligible(nasi, { type: "FIXED", value: 1 })).toBe(true);
  });

  it("voucherDiscount clamps percent to 0..100", () => {
    expect(voucherDiscount({ type: "PERCENT", value: 150 }, 10000)).toBe(10000);
    expect(voucherDiscount({ type: "PERCENT", value: -5 }, 10000)).toBe(0);
    expect(voucherDiscount({ type: "FIXED", value: 5000 }, 0)).toBe(0);
  });
});
