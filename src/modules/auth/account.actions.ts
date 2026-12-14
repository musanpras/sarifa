"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { ACTIVE_FOR_OUTLET } from "@/modules/order/state-machine";
import { destroyAllSessions, destroySession, getSessionUser } from "./session";
import { cookies } from "next/headers";

export type ActionResult = { ok: true; message?: string } | { ok: false; message: string };

async function customer() {
  const u = await getSessionUser();
  if (!u || u.role !== "CUSTOMER") throw new AppError("Silakan masuk terlebih dahulu.", 401);
  return u;
}

const profileSchema = z.object({ name: z.string().trim().min(2, "Nama minimal 2 huruf").max(60) });

export async function updateProfile(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  try {
    const u = await customer();
    const { name } = profileSchema.parse({ name: form.get("name") });
    await db.user.update({ where: { id: u.id }, data: { name } });
    revalidatePath("/akun");
    return { ok: true, message: "Nama disimpan." };
  } catch (e) {
    return { ok: false, message: e instanceof z.ZodError ? e.issues[0].message : e instanceof AppError ? e.message : "Gagal menyimpan." };
  }
}

/** Marketing consent is separate from the mandatory terms (UU PDP). */
export async function setMarketingConsent(value: boolean): Promise<ActionResult> {
  const u = await customer();
  await db.user.update({ where: { id: u.id }, data: { marketingConsent: value } });
  revalidatePath("/akun");
  return { ok: true, message: value ? "Info promo akan dikirim ke WhatsApp." : "Info promo dimatikan." };
}

export async function deleteAddress(id: string): Promise<ActionResult> {
  const u = await customer();
  await db.address.deleteMany({ where: { id, userId: u.id } });
  revalidatePath("/akun");
  return { ok: true, message: "Alamat dihapus." };
}

export async function logout() {
  await destroySession();
  redirect("/");
}

/**
 * Delete account (FR-04): personal data is removed or anonymized, transactions stay
 * without identity. Blocked while an order is still running.
 */
export async function deleteAccount(): Promise<ActionResult> {
  const u = await customer();
  const active = await db.order.count({ where: { customerId: u.id, status: { in: [...ACTIVE_FOR_OUTLET, "AWAITING_PAYMENT"] } } });
  if (active > 0) return { ok: false, message: "Masih ada pesanan berjalan. Hapus akun setelah pesanan selesai." };
  const now = new Date();
  await db.$transaction([
    db.address.deleteMany({ where: { userId: u.id } }),
    db.cart.deleteMany({ where: { userId: u.id } }),
    db.order.updateMany({
      where: { customerId: u.id },
      data: {
        contactName: "Pelanggan (dihapus)",
        contactPhone: null,
        guestName: null,
        guestPhone: null,
        addressDetail: null,
        addressLandmark: null,
        addressLabel: null,
        addressLat: null,
        addressLng: null,
        notes: null,
      },
    }),
    db.voucherRedemption.updateMany({ where: { userId: u.id }, data: { phone: `deleted:${u.id}` } }),
    db.user.update({
      where: { id: u.id },
      data: { name: "Pengguna dihapus", phone: null, email: null, marketingConsent: false, isActive: false, deletedAt: now },
    }),
    db.auditLog.create({ data: { actorId: u.id, action: "user.deleted_self", entity: "User", entityId: u.id } }),
  ]);
  await destroyAllSessions(u.id);
  (await cookies()).delete("sarifa_session");
  (await cookies()).delete("sarifa_guest");
  return { ok: true };
}
