import { describe, expect, it } from "vitest";
import { APP_ONLY_MESSAGE, evaluateVoucher, normalizeVoucherCode, shouldReleaseRedemption, type VoucherContext, type VoucherLike } from "./voucher-rules";

const now = new Date("2026-12-14T05:00:00Z");

const base: VoucherLike = {
  code: "HEMAT10",
  outletId: null,
  appOnly: false,
  type: "PERCENT",
  value: 10,
  maxDiscount: 10000,
  minSubtotal: 20000,
  startsAt: new Date("2026-12-01T00:00:00Z"),
  endsAt: new Date("2026-12-31T00:00:00Z"),
  totalQuota: 100,
  perUserQuota: 1,
  orderTypes: [],
  categoryIds: [],
  itemIds: [],
  dailyBudget: null,
  monthlyBudget: null,
  allowPayAtPlace: true,
  isActive: true,
};

const ctx: VoucherContext = {
  now,
  channel: "WEB",
  outletId: "o1",
  orderType: "PICKUP",
  paymentMethod: "ONLINE",
  lines: [{ itemId: "nasi", categoryId: "makanan", unitPrice: 25000, qty: 2 }],
  usage: { totalUsed: 0, userUsed: 0, spentToday: 0, spentThisMonth: 0 },
};

const ev = (v: Partial<VoucherLike> = {}, c: Partial<VoucherContext> = {}) => evaluateVoucher({ ...base, ...v }, { ...ctx, ...c });

describe("evaluateVoucher", () => {
  it("accepts a valid voucher and returns the discount", () => {
    const r = ev();
    expect(r).toMatchObject({ ok: true, discount: 5000 });
  });

  it("rejects an inactive voucher", () => {
    expect(ev({ isActive: false })).toMatchObject({ ok: false, reason: "INACTIVE" });
  });

  it("rejects an app-only voucher on the website with the app message", () => {
    const r = ev({ appOnly: true });
    expect(r).toMatchObject({ ok: false, reason: "APP_ONLY" });
    if (!r.ok) expect(r.message).toBe(APP_ONLY_MESSAGE);
    expect(r.ok ? "" : r.message).toContain("Voucher ini khusus aplikasi Sarifa");
  });

  it("accepts an app-only voucher on the APP channel", () => {
    expect(ev({ appOnly: true }, { channel: "APP" })).toMatchObject({ ok: true });
  });

  it("rejects a voucher for another outlet", () => {
    expect(ev({ outletId: "o2" })).toMatchObject({ ok: false, reason: "WRONG_OUTLET" });
    expect(ev({ outletId: "o1" })).toMatchObject({ ok: true });
  });

  it("rejects before the start and at/after the end", () => {
    expect(ev({ startsAt: new Date("2026-12-15T00:00:00Z") })).toMatchObject({ ok: false, reason: "NOT_STARTED" });
    expect(ev({ endsAt: now })).toMatchObject({ ok: false, reason: "EXPIRED" });
  });

  it("checks the order type", () => {
    expect(ev({ orderTypes: ["DELIVERY"] })).toMatchObject({ ok: false, reason: "ORDER_TYPE" });
    expect(ev({ orderTypes: ["PICKUP"] }, { orderType: "DELIVERY" })).toMatchObject({ ok: false, reason: "ORDER_TYPE" });
    expect(ev({ orderTypes: ["PICKUP", "DELIVERY"] })).toMatchObject({ ok: true });
  });

  it("can exclude bayar di tempat", () => {
    expect(ev({ allowPayAtPlace: false }, { paymentMethod: "PAY_AT_PLACE" })).toMatchObject({ ok: false, reason: "PAYMENT_METHOD" });
    expect(ev({ allowPayAtPlace: false }, { paymentMethod: "ONLINE" })).toMatchObject({ ok: true });
  });

  it("enforces the minimum subtotal", () => {
    const r = ev({ minSubtotal: 60000 });
    expect(r).toMatchObject({ ok: false, reason: "MIN_SUBTOTAL" });
    if (!r.ok) expect(r.message).toContain("Rp 60.000");
  });

  it("rejects when no cart line matches the item or category scope", () => {
    expect(ev({ categoryIds: ["minuman"] })).toMatchObject({ ok: false, reason: "NOT_ELIGIBLE" });
    expect(ev({ itemIds: ["nasi"] })).toMatchObject({ ok: true });
  });

  it("enforces the total quota", () => {
    expect(ev({}, { usage: { ...ctx.usage, totalUsed: 100 } })).toMatchObject({ ok: false, reason: "QUOTA_EXHAUSTED" });
    expect(ev({ totalQuota: null }, { usage: { ...ctx.usage, totalUsed: 100000 } })).toMatchObject({ ok: true });
  });

  it("enforces the per-user quota", () => {
    expect(ev({}, { usage: { ...ctx.usage, userUsed: 1 } })).toMatchObject({ ok: false, reason: "USER_QUOTA" });
    expect(ev({ perUserQuota: null }, { usage: { ...ctx.usage, userUsed: 5 } })).toMatchObject({ ok: true });
  });

  it("enforces the daily budget including this order's discount", () => {
    expect(ev({ dailyBudget: 100000 }, { usage: { ...ctx.usage, spentToday: 95000 } })).toMatchObject({ ok: true });
    expect(ev({ dailyBudget: 100000 }, { usage: { ...ctx.usage, spentToday: 95001 } })).toMatchObject({ ok: false, reason: "DAILY_BUDGET" });
  });

  it("enforces the monthly budget", () => {
    expect(ev({ monthlyBudget: 5000 }, { usage: { ...ctx.usage, spentThisMonth: 1 } })).toMatchObject({ ok: false, reason: "MONTHLY_BUDGET" });
    expect(ev({ monthlyBudget: 5000 })).toMatchObject({ ok: true });
  });

  it("supports a fixed voucher", () => {
    expect(ev({ type: "FIXED", value: 7000, maxDiscount: null })).toMatchObject({ ok: true, discount: 7000 });
  });
});

describe("voucher helpers", () => {
  it("releases only while the period runs", () => {
    expect(shouldReleaseRedemption(base, now)).toBe(true);
    expect(shouldReleaseRedemption({ endsAt: now }, now)).toBe(false);
  });

  it("normalizes codes", () => {
    expect(normalizeVoucherCode("  hemat 10 ")).toBe("HEMAT10");
  });
});
