"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { wibDayRange } from "@/lib/time";
import { requirePermission } from "@/modules/auth/guards";
import { adminOutletId, f, formToObject, handle, type FormState } from "./action-utils";
import { audit } from "./audit";

/** Record the cash a courier handed over for one WIB day. Expected amount is recomputed on the server. */
export async function settleCash(courierId: string, date: string, _: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    const user = await requirePermission("settlement.manage");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new AppError("Tanggal tidak valid.", 422);
    const { settledAmount, note } = z.object({ settledAmount: f.rupiah("Nominal disetor"), note: f.text(200) }).parse(formToObject(form));
    const outletId = await adminOutletId(user);
    const { start, end } = wibDayRange(date);
    const agg = await db.order.aggregate({ where: { outletId, courierId, type: "DELIVERY", paymentMethod: "PAY_AT_PLACE", cashReceivedAt: { gte: start, lt: end } }, _sum: { total: true } });
    const expectedAmount = agg._sum.total ?? 0;
    const before = await db.cashSettlement.findUnique({ where: { courierId_date: { courierId, date } } });
    const s = await db.cashSettlement.upsert({
      where: { courierId_date: { courierId, date } },
      create: { outletId, courierId, date, expectedAmount, settledAmount, settledById: user.id, note: note || null },
      update: { expectedAmount, settledAmount, settledById: user.id, settledAt: new Date(), note: note || null },
    });
    await audit({
      actorId: user.id,
      action: "settlement.record",
      entity: "CashSettlement",
      entityId: s.id,
      before: before ? { settledAmount: before.settledAmount, expectedAmount: before.expectedAmount } : null,
      after: { date, courierId, expectedAmount, settledAmount, note: note || null },
    });
    revalidatePath("/admin/setoran");
    const gap = settledAmount - expectedAmount;
    return { ok: true, message: gap === 0 ? "Setoran dicatat, sesuai." : `Setoran dicatat. Selisih ${gap > 0 ? "+" : "-"}Rp ${Math.abs(gap).toLocaleString("id-ID")}.` };
  });
}
