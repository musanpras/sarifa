"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { AppError, notFound } from "@/lib/errors";
import { parseWibLocal } from "@/lib/time";
import { requirePermission } from "@/modules/auth/guards";
import { normalizeVoucherCode } from "@/modules/voucher/voucher-rules";
import { f, formToObject, handle, type FormState } from "./action-utils";
import { audit, diff } from "./audit";

const dateTime = (label: string) =>
  z
    .string()
    .transform((s) => parseWibLocal(s))
    .pipe(z.date({ error: `${label} wajib diisi.` }));

const schema = z
  .object({
    code: z
      .string()
      .transform(normalizeVoucherCode)
      .pipe(z.string().regex(/^[A-Z0-9_-]{3,24}$/, "Kode 3 sampai 24 karakter: huruf, angka, - atau _.")),
    description: f.text(200),
    appOnly: f.checkbox(),
    type: z.enum(["PERCENT", "FIXED"]),
    value: f.int("Nilai", 1, 100_000_000),
    maxDiscount: f.optionalInt(1),
    minSubtotal: f.rupiah("Minimal belanja"),
    startsAt: dateTime("Mulai"),
    endsAt: dateTime("Berakhir"),
    totalQuota: f.optionalInt(1),
    perUserQuota: f.optionalInt(1),
    orderTypes: f.list().pipe(z.array(z.enum(["PICKUP", "DELIVERY"]))),
    categoryIds: f.list(),
    itemIds: f.list(),
    dailyBudget: f.optionalInt(1),
    monthlyBudget: f.optionalInt(1),
    allowPayAtPlace: f.checkbox(),
    isActive: f.checkbox(),
  })
  .superRefine((v, ctx) => {
    if (v.type === "PERCENT" && v.value > 100) ctx.addIssue({ code: "custom", path: ["value"], message: "Persen maksimal 100." });
    if (v.endsAt <= v.startsAt) ctx.addIssue({ code: "custom", path: ["endsAt"], message: "Harus setelah waktu mulai." });
  });

export async function saveVoucher(voucherId: string | null, _: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    const user = await requirePermission("promo.manage");
    const input = schema.parse(formToObject(form));
    let id = voucherId;
    try {
      if (voucherId) {
        const before = await db.voucher.findUnique({ where: { id: voucherId }, include: { _count: { select: { redemptions: true } } } });
        if (!before) throw notFound();
        if (before.code !== input.code && before._count.redemptions > 0) throw new AppError("Kode tidak bisa diubah karena sudah pernah dipakai.", 409);
        const { _count, ...plain } = before;
        void _count;
        await db.voucher.update({ where: { id: voucherId }, data: input });
        const d = diff(plain as unknown as Record<string, unknown>, input);
        if (d.changed) await audit({ actorId: user.id, action: "voucher.update", entity: "Voucher", entityId: voucherId, before: d.before, after: d.after });
      } else {
        const v = await db.voucher.create({ data: input });
        id = v.id;
        await audit({ actorId: user.id, action: "voucher.create", entity: "Voucher", entityId: v.id, after: { ...input, startsAt: input.startsAt.toISOString(), endsAt: input.endsAt.toISOString() } });
      }
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return { ok: false, message: "Kode voucher sudah dipakai.", errors: { code: "Kode sudah ada." } };
      throw e;
    }
    revalidatePath("/admin/voucher");
    revalidatePath("/");
    if (!voucherId) redirect(`/admin/voucher/${id}`);
    return { ok: true, message: "Voucher disimpan." };
  });
}
