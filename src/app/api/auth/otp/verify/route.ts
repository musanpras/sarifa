import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { clientIp, json, parseBody, route } from "@/lib/http";
import { enforce } from "@/lib/rate-limit";
import { verifyOtp } from "@/modules/auth/otp.service";
import { otpVerifySchema } from "@/modules/auth/schemas";
import { createGuestVerification, createSession } from "@/modules/auth/session";

export const POST = route(async (req: NextRequest) => {
  const input = await parseBody(req, otpVerifySchema);
  await enforce(`otp-verify:ip:${clientIp(req)}`, 30, 900);
  await verifyOtp(input.phone, input.code);

  if (input.purpose === "guest") {
    await createGuestVerification(input.phone);
    return json({ ok: true, phone: input.phone });
  }

  // Login: one phone number = one account (FR-01).
  let user = await db.user.findUnique({ where: { phone: input.phone } });
  if (user && user.role !== "CUSTOMER") throw new AppError("Nomor ini terdaftar sebagai akun staf. Masuk lewat halaman staf.", 403, "STAFF_PHONE");
  if (user && (!user.isActive || user.deletedAt)) throw new AppError("Akun ini sudah tidak aktif.", 403, "INACTIVE");
  const isNew = !user;
  if (!user) {
    user = await db.user.create({ data: { phone: input.phone, name: input.name || "Pelanggan Sarifa", role: "CUSTOMER", termsAcceptedAt: new Date() } });
  }
  await createSession(user, req.headers.get("user-agent"));
  // A verified login also counts as a verified phone for checkout.
  await createGuestVerification(input.phone);
  return json({ ok: true, isNew, name: user.name });
});
