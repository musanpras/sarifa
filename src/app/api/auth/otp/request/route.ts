import type { NextRequest } from "next/server";
import { clientIp, json, parseBody, route } from "@/lib/http";
import { enforce } from "@/lib/rate-limit";
import { requestOtp } from "@/modules/auth/otp.service";
import { otpRequestSchema } from "@/modules/auth/schemas";

export const POST = route(async (req: NextRequest) => {
  const { phone } = await parseBody(req, otpRequestSchema);
  await enforce(`otp:ip:${clientIp(req)}`, 20, 3600, "Terlalu banyak permintaan kode dari jaringan ini. Coba lagi nanti.");
  const { expiresAt } = await requestOtp(phone);
  return json({ ok: true, phone, expiresAt });
});
