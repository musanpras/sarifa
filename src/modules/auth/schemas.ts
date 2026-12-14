import { z } from "zod";
import { normalizePhone } from "@/lib/phone";

export const phoneSchema = z
  .string()
  .trim()
  .transform((v, ctx) => {
    const n = normalizePhone(v);
    if (!n) {
      ctx.addIssue({ code: "custom", message: "Nomor HP tidak valid. Contoh: 0812 3456 7890" });
      return z.NEVER;
    }
    return n;
  });

export const otpRequestSchema = z.object({ phone: phoneSchema });

export const otpVerifySchema = z.object({
  phone: phoneSchema,
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Kode terdiri dari 6 angka"),
  purpose: z.enum(["login", "guest"]),
  name: z.string().trim().max(60).optional(),
});

export const staffLoginSchema = z.object({
  identifier: z.string().trim().min(3, "Isi email atau username").max(120),
  password: z.string().min(1, "Isi password").max(200),
});

export const passwordSchema = z
  .string()
  .min(10, "Password minimal 10 karakter")
  .max(200)
  .refine((v) => /[a-zA-Z]/.test(v) && /\d/.test(v), "Gabungkan huruf dan angka");

export const changePasswordSchema = z
  .object({ current: z.string().min(1, "Isi password saat ini"), next: passwordSchema, confirm: z.string() })
  .refine((v) => v.next === v.confirm, { path: ["confirm"], message: "Konfirmasi password tidak sama" })
  .refine((v) => v.next !== v.current, { path: ["next"], message: "Password baru harus berbeda" });
