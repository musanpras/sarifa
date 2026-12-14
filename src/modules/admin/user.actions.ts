"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { AppError, notFound } from "@/lib/errors";
import { normalizePhone } from "@/lib/phone";
import { requirePermission } from "@/modules/auth/guards";
import { hashPassword, temporaryPassword } from "@/modules/auth/password";
import { destroyAllSessions } from "@/modules/auth/session";
import { adminOutletId, f, formToObject, handle, type FormState } from "./action-utils";
import { audit } from "./audit";

const STAFF_ROLES = ["STAFF", "COURIER", "OUTLET_ADMIN", "SUPER_ADMIN"] as const;

const createSchema = z.object({
  name: f.required("Nama", 80),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9._]{3,30}$/, "3 sampai 30 karakter: huruf kecil, angka, titik atau garis bawah."),
  role: z.enum(STAFF_ROLES),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .transform((s) => s || null)
    .pipe(z.email("Email tidak valid.").nullable()),
  phone: z
    .string()
    .trim()
    .transform((s, ctx) => {
      if (!s) return null;
      const n = normalizePhone(s);
      if (!n) ctx.addIssue({ code: "custom", message: "Nomor HP tidak valid." });
      return n;
    }),
});

/** New back-office account with a one-time temporary password (must be changed at first login). */
export async function createStaff(_: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    const admin = await requirePermission("users.manage");
    const input = createSchema.parse(formToObject(form));
    const password = temporaryPassword();
    const outletId = input.role === "SUPER_ADMIN" ? null : await adminOutletId(admin);
    try {
      const u = await db.user.create({ data: { ...input, outletId, passwordHash: await hashPassword(password), mustChangePassword: true } });
      await audit({ actorId: admin.id, action: "user.create", entity: "User", entityId: u.id, after: { name: u.name, username: u.username, role: u.role } });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        const field = String((e.meta?.target as string[] | undefined)?.join(",") ?? "");
        const msg = field.includes("phone") ? "Nomor HP sudah dipakai akun lain (mungkin akun pelanggan)." : field.includes("email") ? "Email sudah dipakai." : "Username sudah dipakai.";
        return { ok: false, message: msg };
      }
      throw e;
    }
    revalidatePath("/admin/pengguna");
    return { ok: true, message: "Akun dibuat.", secret: `${input.username} / ${password}` };
  });
}

async function target(id: string) {
  const admin = await requirePermission("users.manage");
  const user = await db.user.findUnique({ where: { id } });
  if (!user || user.role === "CUSTOMER") throw notFound("Akun tidak ditemukan.");
  return { admin, user };
}

export async function resetStaffPassword(id: string, _: FormState): Promise<FormState> {
  return handle(async () => {
    const { admin, user } = await target(id);
    const password = temporaryPassword();
    await db.user.update({ where: { id }, data: { passwordHash: await hashPassword(password), mustChangePassword: true } });
    await destroyAllSessions(id);
    await audit({ actorId: admin.id, action: "user.reset_password", entity: "User", entityId: id });
    revalidatePath("/admin/pengguna");
    return { ok: true, message: "Password direset. Semua sesi akun ini dikeluarkan.", secret: `${user.username ?? user.email} / ${password}` };
  });
}

export async function setStaffActive(id: string, _: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    const { admin, user } = await target(id);
    const isActive = form.get("isActive") === "true";
    if (user.id === admin.id && !isActive) throw new AppError("Tidak bisa menonaktifkan akun sendiri.", 409);
    await db.user.update({ where: { id }, data: { isActive } });
    if (!isActive) await destroyAllSessions(id);
    await audit({ actorId: admin.id, action: isActive ? "user.activate" : "user.deactivate", entity: "User", entityId: id, before: { isActive: user.isActive }, after: { isActive } });
    revalidatePath("/admin/pengguna");
    return { ok: true, message: isActive ? "Akun diaktifkan." : "Akun dinonaktifkan dan dikeluarkan dari semua perangkat." };
  });
}

export async function changeStaffRole(id: string, _: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    const { admin, user } = await target(id);
    const { role } = z.object({ role: z.enum(STAFF_ROLES) }).parse(formToObject(form));
    if (user.id === admin.id) throw new AppError("Tidak bisa mengubah peran akun sendiri.", 409);
    if (role === user.role) return { ok: true };
    const outletId = role === "SUPER_ADMIN" ? null : (user.outletId ?? (await adminOutletId(admin)));
    await db.user.update({ where: { id }, data: { role, outletId } });
    await destroyAllSessions(id);
    await audit({ actorId: admin.id, action: "user.role", entity: "User", entityId: id, before: { role: user.role }, after: { role } });
    revalidatePath("/admin/pengguna");
    return { ok: true, message: "Peran diubah. Akun perlu masuk ulang." };
  });
}
