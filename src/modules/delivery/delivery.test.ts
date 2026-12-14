import { describe, expect, it } from "vitest";
import { haversineKm, quoteDelivery } from "./geo";
import { ALWAYS_OPEN, isWithinHours, is24Hours, parseHours, storeState, type OperatingHours } from "./hours";
import { firstSlot, isValidSlot, pickupSlots } from "./slots";

const outlet = { lat: 0.5071, lng: 101.4478, deliveryRadiusKm: 15, deliveryFeePerKm: 0 };

describe("haversine & delivery quote", () => {
  it("is zero for the same point", () => {
    expect(haversineKm(outlet, outlet)).toBe(0);
  });
  it("matches a known distance (~111 km per degree of latitude)", () => {
    expect(haversineKm({ lat: 0, lng: 101 }, { lat: 1, lng: 101 })).toBeCloseTo(111.19, 1);
  });
  it("accepts an address inside the radius with free delivery", () => {
    const r = quoteDelivery(outlet, { lat: 0.53, lng: 101.45 });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.fee).toBe(0);
  });
  it("charges per km when the admin sets a tariff", () => {
    const r = quoteDelivery({ ...outlet, deliveryFeePerKm: 2000 }, { lat: 0.5521, lng: 101.4478 });
    expect(r).toMatchObject({ ok: true, distanceKm: 5, fee: 10000 });
  });
  it("rejects an address outside the radius with a clear message", () => {
    const r = quoteDelivery(outlet, { lat: 0.9, lng: 101.4478 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/di luar area antar/);
  });
});

describe("operating hours", () => {
  const at = (iso: string) => new Date(iso);
  const custom: OperatingHours = {
    ...ALWAYS_OPEN,
    mon: { open: "08:00", close: "22:00", closed: false },
    tue: { open: "20:00", close: "02:00", closed: false },
    wed: { open: "00:00", close: "24:00", closed: true },
  };

  it("24 hours is always open", () => {
    expect(isWithinHours(ALWAYS_OPEN, at("2026-12-14T19:30:00Z"))).toBe(true);
    expect(is24Hours(ALWAYS_OPEN)).toBe(true);
    expect(is24Hours(custom)).toBe(false);
  });
  it("respects a same-day range in WIB", () => {
    // 2026-12-14 is a Monday. 07:59 WIB = 00:59Z
    expect(isWithinHours(custom, at("2026-12-14T00:59:00Z"))).toBe(false);
    expect(isWithinHours(custom, at("2026-12-14T01:00:00Z"))).toBe(true);
    expect(isWithinHours(custom, at("2026-12-14T15:00:00Z"))).toBe(false); // 22:00 WIB
  });
  it("handles an overnight range across midnight", () => {
    // Tuesday 23:00 WIB = Tue 16:00Z ; Wednesday 01:30 WIB = Tue 18:30Z ; Wednesday 02:00 WIB closed
    expect(isWithinHours(custom, at("2026-12-15T16:00:00Z"))).toBe(true);
    expect(isWithinHours(custom, at("2026-12-15T18:30:00Z"))).toBe(true);
    expect(isWithinHours(custom, at("2026-12-15T19:00:00Z"))).toBe(false);
  });
  it("parses partial JSON with defaults", () => {
    expect(parseHours(null)).toEqual(ALWAYS_OPEN);
    expect(parseHours({ mon: { open: "09:00", close: "17:00" } }).mon).toEqual({ open: "09:00", close: "17:00", closed: false });
  });
  it("derives store state", () => {
    const now = at("2026-12-14T05:00:00Z");
    expect(storeState({ isOpen: true, isDeliveryOpen: true, operatingHours: ALWAYS_OPEN }, now)).toEqual({ open: true, deliveryOpen: true, message: null });
    expect(storeState({ isOpen: false, isDeliveryOpen: true, operatingHours: ALWAYS_OPEN }, now).open).toBe(false);
    expect(storeState({ isOpen: true, isDeliveryOpen: false, operatingHours: ALWAYS_OPEN }, now)).toMatchObject({ open: true, deliveryOpen: false });
    expect(storeState({ isOpen: true, isDeliveryOpen: true, operatingHours: custom }, at("2026-12-16T05:00:00Z")).open).toBe(false);
  });
});

describe("pickup slots", () => {
  const now = new Date("2026-12-14T05:07:00Z");
  const opts = { now, intervalMinutes: 15, leadMinutes: 15, horizonHours: 24, hours: ALWAYS_OPEN };

  it("starts at the first 15-minute boundary after the lead time", () => {
    expect(firstSlot(now, 15, 15).toISOString()).toBe("2026-12-14T05:30:00.000Z");
  });
  it("offers slots every 15 minutes up to 24 hours ahead", () => {
    const s = pickupSlots(opts);
    expect(s[0].toISOString()).toBe("2026-12-14T05:30:00.000Z");
    expect(s[1].getTime() - s[0].getTime()).toBe(15 * 60_000);
    expect(s.at(-1)!.getTime()).toBeLessThanOrEqual(now.getTime() + 24 * 3600_000);
    expect(s.length).toBe(95);
  });
  it("skips closed hours", () => {
    const hours = { ...ALWAYS_OPEN, mon: { open: "00:00", close: "13:00", closed: false } };
    const s = pickupSlots({ ...opts, hours });
    // Monday 13:00 WIB = 06:00Z, so 05:30 and 05:45 are the only Monday slots left
    expect(s.filter((d) => d < new Date("2026-12-14T17:00:00Z")).map((d) => d.toISOString())).toEqual(["2026-12-14T05:30:00.000Z", "2026-12-14T05:45:00.000Z"]);
  });
  it("validates a submitted slot", () => {
    expect(isValidSlot(new Date("2026-12-14T05:30:00Z"), opts)).toBe(true);
    expect(isValidSlot(new Date("2026-12-14T05:15:00Z"), opts)).toBe(false); // too soon
    expect(isValidSlot(new Date("2026-12-14T05:40:00Z"), opts)).toBe(false); // not aligned
    expect(isValidSlot(new Date("2026-12-15T06:00:00Z"), opts)).toBe(false); // beyond 24h
    expect(isValidSlot(new Date("invalid"), opts)).toBe(false);
  });
});
