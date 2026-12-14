import "server-only";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { AppError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { db } from "@/lib/db";
import type { SessionUser } from "@/modules/auth/session";
import { getDefaultOutlet } from "@/modules/catalog/catalog.service";

/** Result shape every admin form action returns (consumed by <ActionForm>). */
export type FormState = { ok: boolean; message?: string; errors?: Record<string, string>; secret?: string } | null;

/** Wraps an admin action: maps validation and domain errors to a FormState, lets redirects through. */
export async function handle(fn: () => Promise<FormState>): Promise<FormState> {
  try {
    return await fn();
  } catch (e) {
    unstable_rethrow(e);
    if (e instanceof z.ZodError) {
      const errors: Record<string, string> = {};
      for (const issue of e.issues) {
        const key = issue.path.join(".");
        errors[key] ??= issue.message;
      }
      return { ok: false, message: "Periksa kembali isian yang ditandai.", errors };
    }
    if (e instanceof AppError) return { ok: false, message: e.message };
    logger.error("admin.action_failed", { error: e instanceof Error ? e.message : String(e) });
    return { ok: false, message: "Terjadi kesalahan. Coba lagi." };
  }
}

/** FormData to a plain object. Checkboxes arrive as "on"; repeated keys become arrays. */
export function formToObject(form: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of form.entries()) {
    if (k.startsWith("$ACTION")) continue;
    if (k in out) out[k] = ([] as unknown[]).concat(out[k], v);
    else out[k] = v;
  }
  return out;
}

/** Zod helpers for HTML form values. */
export const f = {
  text: (max = 200) => z.string().trim().max(max, `Maksimal ${max} karakter.`),
  required: (label: string, max = 200) => z.string().trim().min(1, `${label} wajib diisi.`).max(max, `Maksimal ${max} karakter.`),
  rupiah: (label: string) =>
    z
      .string()
      .trim()
      .transform((s) => s.replace(/[^\d]/g, ""))
      .pipe(z.string().min(1, `${label} wajib diisi.`))
      .transform(Number)
      .pipe(z.number().int().min(0).max(100_000_000, `${label} terlalu besar.`)),
  optionalInt: (min = 0, max = 1_000_000_000) =>
    z
      .string()
      .trim()
      .transform((s) => s.replace(/[^\d]/g, ""))
      .transform((s) => (s === "" ? null : Number(s)))
      .pipe(z.number().int().min(min).max(max).nullable()),
  int: (label: string, min: number, max: number) =>
    z.coerce
      .number({ error: `${label} harus angka.` })
      .int(`${label} harus bilangan bulat.`)
      .min(min, `${label} minimal ${min}.`)
      .max(max, `${label} maksimal ${max}.`),
  number: (label: string, min: number, max: number) =>
    z.coerce
      .number({ error: `${label} harus angka.` })
      .min(min, `${label} minimal ${min}.`)
      .max(max, `${label} maksimal ${max}.`),
  checkbox: () => z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()),
  list: () => z.preprocess((v) => (v == null || v === "" ? [] : Array.isArray(v) ? v : [v]), z.array(z.string())),
};

/** The outlet an admin works on: their own, or the default one for a super admin. */
export async function adminOutletId(user: SessionUser): Promise<string> {
  if (user.outletId) return user.outletId;
  return (await getDefaultOutlet()).id;
}

export async function assertOwnRecord(user: SessionUser, outletId: string | null) {
  if (user.role === "SUPER_ADMIN") return;
  if (outletId && outletId !== user.outletId) throw new AppError("Data ini milik outlet lain.", 403);
}

export { db };
