import "server-only";
import { db } from "@/lib/db";
import { hmac, randomDigits, safeEqual } from "@/lib/crypto";
import { AppError, tooMany } from "@/lib/errors";
import { sendSafely } from "@/modules/messaging/provider";
import { canRequestOtp, OTP_POLICY, verifyOtpAttempt } from "./otp-rules";

const hashCode = (phone: string, code: string) => hmac(`otp:${phone}:${code}`);

async function currentLock(phone: string, now: Date): Promise<Date | null> {
  const locked = await db.otpCode.findFirst({
    where: { phone, lockedUntil: { gt: now } },
    orderBy: { lockedUntil: "desc" },
    select: { lockedUntil: true },
  });
  return locked?.lockedUntil ?? null;
}

export async function requestOtp(phone: string, now = new Date()): Promise<{ expiresAt: Date }> {
  const recent = await db.otpCode.findMany({
    where: { phone, createdAt: { gt: new Date(now.getTime() - 3_600_000) } },
    select: { createdAt: true },
  });
  const check = canRequestOtp({ now, requestsLastHour: recent.map((r) => r.createdAt), lockedUntil: await currentLock(phone, now) });
  if (!check.ok) throw tooMany(check.message);

  const code = randomDigits(OTP_POLICY.length);
  const expiresAt = new Date(now.getTime() + OTP_POLICY.ttlMinutes * 60_000);
  // Only the newest code is valid: invalidate earlier unused ones.
  await db.otpCode.updateMany({ where: { phone, consumedAt: null }, data: { consumedAt: now } });
  await db.otpCode.create({ data: { phone, codeHash: hashCode(phone, code), expiresAt } });

  const sent = await sendSafely({
    to: phone,
    kind: "otp",
    body: `${code} adalah kode masuk Sarifa kamu. Berlaku ${OTP_POLICY.ttlMinutes} menit. Jangan berikan kode ini ke siapa pun, termasuk staf Sarifa.`,
  });
  if (!sent) throw new AppError("Kode belum bisa dikirim ke WhatsApp. Coba lagi sebentar lagi.", 502, "OTP_SEND_FAILED");
  return { expiresAt };
}

export async function verifyOtp(phone: string, code: string, now = new Date()): Promise<void> {
  const lock = await currentLock(phone, now);
  const latest = await db.otpCode.findFirst({ where: { phone }, orderBy: { createdAt: "desc" } });
  const state = latest ? { ...latest, lockedUntil: lock ?? latest.lockedUntil } : null;
  const matches = Boolean(latest) && safeEqual(hashCode(phone, code), latest!.codeHash);
  const result = verifyOtpAttempt(state, matches, now);

  if (result.ok) {
    // Conditional update: a code can be consumed once even under concurrent requests.
    const consumed = await db.otpCode.updateMany({ where: { id: latest!.id, consumedAt: null }, data: { consumedAt: now } });
    if (consumed.count !== 1) throw new AppError("Kode sudah dipakai. Minta kode baru.", 400, "OTP_USED");
    return;
  }
  if (latest && (result.reason === "WRONG_CODE" || (result.reason === "LOCKED" && result.attempts > latest.attempts))) {
    await db.otpCode.update({
      where: { id: latest.id },
      data: { attempts: result.attempts, lockedUntil: result.lockedUntil, consumedAt: result.lockedUntil ? now : undefined },
    });
  }
  throw new AppError(result.message, result.reason === "LOCKED" ? 429 : 400, `OTP_${result.reason}`);
}
