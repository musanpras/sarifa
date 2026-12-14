import { describe, expect, it } from "vitest";
import { canRequestOtp, OTP_POLICY, verifyOtpAttempt } from "./otp-rules";
import { can, canSeeCustomerContact, homeFor, PERMISSIONS } from "./permissions";

const now = new Date("2026-12-14T05:00:00Z");
const minsAgo = (m: number) => new Date(now.getTime() - m * 60_000);
const minsFromNow = (m: number) => new Date(now.getTime() + m * 60_000);

describe("OTP request limits", () => {
  it("allows up to 5 requests per hour per number", () => {
    expect(canRequestOtp({ now, requestsLastHour: [minsAgo(1), minsAgo(2), minsAgo(3), minsAgo(4)], lockedUntil: null }).ok).toBe(true);
    const r = canRequestOtp({ now, requestsLastHour: [minsAgo(1), minsAgo(2), minsAgo(3), minsAgo(4), minsAgo(50)], lockedUntil: null });
    expect(r).toMatchObject({ ok: false, reason: "TOO_MANY_REQUESTS" });
    if (!r.ok) expect(r.retryAt.toISOString()).toBe(minsFromNow(10).toISOString());
  });
  it("ignores requests older than an hour", () => {
    expect(canRequestOtp({ now, requestsLastHour: [minsAgo(61), minsAgo(62), minsAgo(63), minsAgo(64), minsAgo(65)], lockedUntil: null }).ok).toBe(true);
  });
  it("blocks while the number is locked", () => {
    expect(canRequestOtp({ now, requestsLastHour: [], lockedUntil: minsFromNow(3) })).toMatchObject({ ok: false, reason: "LOCKED" });
    expect(canRequestOtp({ now, requestsLastHour: [], lockedUntil: minsAgo(1) }).ok).toBe(true);
  });
});

describe("OTP verification", () => {
  const fresh = { expiresAt: minsFromNow(5), attempts: 0, lockedUntil: null, consumedAt: null };

  it("uses a 6-digit code valid for 5 minutes", () => {
    expect(OTP_POLICY.length).toBe(6);
    expect(OTP_POLICY.ttlMinutes).toBe(5);
  });
  it("accepts the right code", () => {
    expect(verifyOtpAttempt(fresh, true, now)).toEqual({ ok: true });
  });
  it("rejects an expired code even if it matches", () => {
    expect(verifyOtpAttempt({ ...fresh, expiresAt: now }, true, now)).toMatchObject({ ok: false, reason: "EXPIRED" });
  });
  it("counts wrong attempts", () => {
    expect(verifyOtpAttempt(fresh, false, now)).toMatchObject({ ok: false, reason: "WRONG_CODE", attempts: 1 });
  });
  it("locks for 15 minutes on the 5th wrong attempt", () => {
    const r = verifyOtpAttempt({ ...fresh, attempts: 4 }, false, now);
    expect(r).toMatchObject({ ok: false, reason: "LOCKED", attempts: 5 });
    if (!r.ok) expect(r.lockedUntil?.toISOString()).toBe(minsFromNow(15).toISOString());
  });
  it("stays locked even with the right code", () => {
    expect(verifyOtpAttempt({ ...fresh, attempts: 5, lockedUntil: minsFromNow(10) }, true, now)).toMatchObject({ ok: false, reason: "LOCKED" });
  });
  it("rejects a consumed or missing code", () => {
    expect(verifyOtpAttempt(null, true, now)).toMatchObject({ ok: false, reason: "NOT_FOUND" });
    expect(verifyOtpAttempt({ ...fresh, consumedAt: minsAgo(1) }, true, now)).toMatchObject({ ok: false, reason: "NOT_FOUND" });
  });
});

describe("role permissions", () => {
  it("staff and couriers cannot change prices, promos or settings", () => {
    for (const role of ["STAFF", "COURIER", "CUSTOMER"] as const) {
      expect(can(role, "menu.manage")).toBe(false);
      expect(can(role, "promo.manage")).toBe(false);
      expect(can(role, "outlet.settings")).toBe(false);
      expect(can(role, "users.manage")).toBe(false);
    }
  });
  it("only super admin manages promos and users", () => {
    expect(can("SUPER_ADMIN", "promo.manage")).toBe(true);
    expect(can("OUTLET_ADMIN", "promo.manage")).toBe(false);
    expect(can("OUTLET_ADMIN", "users.manage")).toBe(false);
  });
  it("staff process orders, couriers do not", () => {
    expect(can("STAFF", "order.process")).toBe(true);
    expect(can("COURIER", "order.process")).toBe(false);
    expect(can("COURIER", "delivery.update")).toBe(true);
    expect(can("STAFF", "delivery.update")).toBe(false);
  });
  it("customers have no back-office permission at all", () => {
    for (const p of Object.keys(PERMISSIONS) as (keyof typeof PERMISSIONS)[]) expect(can("CUSTOMER", p)).toBe(false);
    expect(can(null, "order.process")).toBe(false);
  });
  it("routes each role to its panel", () => {
    expect(homeFor("COURIER")).toBe("/kurir");
    expect(homeFor("STAFF")).toBe("/outlet");
    expect(homeFor("SUPER_ADMIN")).toBe("/admin");
    expect(homeFor("CUSTOMER")).toBe("/akun");
  });
});

describe("customer contact visibility", () => {
  const order = { courierId: "k1", customerId: "c1", status: "OUT_FOR_DELIVERY" };
  it("couriers only see their assigned orders", () => {
    expect(canSeeCustomerContact("COURIER", "k1", order)).toBe(true);
    expect(canSeeCustomerContact("COURIER", "k2", order)).toBe(false);
  });
  it("staff only see active orders", () => {
    expect(canSeeCustomerContact("STAFF", "s1", order)).toBe(true);
    expect(canSeeCustomerContact("STAFF", "s1", { ...order, status: "COMPLETED" })).toBe(false);
  });
  it("admins always, customers only their own", () => {
    expect(canSeeCustomerContact("OUTLET_ADMIN", "a", { ...order, status: "COMPLETED" })).toBe(true);
    expect(canSeeCustomerContact("CUSTOMER", "c1", order)).toBe(true);
    expect(canSeeCustomerContact("CUSTOMER", "c2", order)).toBe(false);
  });
});
