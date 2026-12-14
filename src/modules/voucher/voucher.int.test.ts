import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { loadUsage, previewVoucher, releaseVoucherForOrder } from "./voucher.service";
import { resetDb, seedBasics } from "../../../test/db-helpers";

let s: Awaited<ReturnType<typeof seedBasics>>;
beforeEach(async () => {
  await resetDb();
  s = await seedBasics();
});

const lines = () => [{ itemId: s.nasi.id, categoryId: s.cat.id, unitPrice: 25000, qty: 2 }];

describe("voucher service", () => {
  it("previews a voucher without reserving it", async () => {
    await db.voucher.create({ data: { code: "PROMO", type: "PERCENT", value: 10, startsAt: new Date(Date.now() - 1000), endsAt: new Date(Date.now() + 3600_000) } });
    const r = await previewVoucher({ code: " promo ", outletId: s.outlet.id, channel: "WEB", orderType: "PICKUP", lines: lines(), phone: null });
    expect(r).toMatchObject({ ok: true, discount: 5000 });
    expect(await db.voucherRedemption.count()).toBe(0);
  });

  it("reports unknown codes", async () => {
    const r = await previewVoucher({ code: "NOPE", outletId: s.outlet.id, channel: "WEB", orderType: "PICKUP", lines: lines(), phone: null });
    expect(r).toMatchObject({ ok: false });
  });

  it("counts usage per phone and per WIB day/month", async () => {
    const v = await db.voucher.create({ data: { code: "X", type: "FIXED", value: 1000, startsAt: new Date(0), endsAt: new Date(Date.now() + 3600_000) } });
    const order = await db.order.create({
      data: { code: "SRF-1", trackingToken: "t", idempotencyKey: "k", outletId: s.outlet.id, contactName: "A", type: "PICKUP", status: "PLACED", paymentMethod: "PAY_AT_PLACE", subtotal: 1, total: 1 },
    });
    await db.voucherRedemption.create({ data: { voucherId: v.id, orderId: order.id, phone: "62811", amount: 1000 } });
    await db.voucherRedemption.create({ data: { voucherId: v.id, orderId: order.id, phone: "62822", amount: 2000, status: "RELEASED" } });
    expect(await loadUsage(db, v.id, "62811", new Date())).toEqual({ totalUsed: 1, userUsed: 1, spentToday: 1000, spentThisMonth: 1000 });
    expect(await loadUsage(db, v.id, "62899", new Date())).toMatchObject({ userUsed: 0 });
    const released = await db.$transaction((tx) => releaseVoucherForOrder(tx, order.id));
    expect(released).toBe(1);
  });
});
