/** OTP policy from the PRD (FR-01), kept pure so it can be tested without a database. */
export const OTP_POLICY = {
  length: 6,
  ttlMinutes: 5,
  maxRequestsPerHour: 5,
  maxAttempts: 5,
  lockMinutes: 15,
} as const;

export type OtpRequestCheck = { ok: true } | { ok: false; reason: "LOCKED" | "TOO_MANY_REQUESTS"; retryAt: Date; message: string };

const fmtMin = (ms: number) => Math.max(1, Math.ceil(ms / 60_000));

export function canRequestOtp(input: { now: Date; requestsLastHour: Date[]; lockedUntil: Date | null }): OtpRequestCheck {
  const { now } = input;
  if (input.lockedUntil && input.lockedUntil > now) {
    return {
      ok: false,
      reason: "LOCKED",
      retryAt: input.lockedUntil,
      message: `Terlalu banyak kode salah. Coba lagi dalam ${fmtMin(input.lockedUntil.getTime() - now.getTime())} menit.`,
    };
  }
  const windowStart = now.getTime() - 60 * 60_000;
  const recent = input.requestsLastHour.filter((d) => d.getTime() > windowStart).sort((a, b) => a.getTime() - b.getTime());
  if (recent.length >= OTP_POLICY.maxRequestsPerHour) {
    const retryAt = new Date(recent[0].getTime() + 60 * 60_000);
    return {
      ok: false,
      reason: "TOO_MANY_REQUESTS",
      retryAt,
      message: `Batas ${OTP_POLICY.maxRequestsPerHour} kode per jam tercapai. Coba lagi dalam ${fmtMin(retryAt.getTime() - now.getTime())} menit.`,
    };
  }
  return { ok: true };
}

export type OtpState = { expiresAt: Date; attempts: number; lockedUntil: Date | null; consumedAt: Date | null };

export type OtpVerifyResult = { ok: true } | { ok: false; reason: "NOT_FOUND" | "EXPIRED" | "LOCKED" | "WRONG_CODE"; attempts: number; lockedUntil: Date | null; message: string };

/**
 * Decide the outcome of one verification attempt. `matches` is whether the hash of the
 * submitted code equals the stored hash. Returns the new attempts/lock to persist.
 */
export function verifyOtpAttempt(state: OtpState | null, matches: boolean, now: Date): OtpVerifyResult {
  if (state?.lockedUntil && state.lockedUntil > now) {
    return {
      ok: false,
      reason: "LOCKED",
      attempts: state.attempts,
      lockedUntil: state.lockedUntil,
      message: `Terlalu banyak kode salah. Coba lagi dalam ${fmtMin(state.lockedUntil.getTime() - now.getTime())} menit.`,
    };
  }
  if (!state || state.consumedAt) {
    return { ok: false, reason: "NOT_FOUND", attempts: state?.attempts ?? 0, lockedUntil: null, message: "Kode tidak ditemukan. Minta kode baru." };
  }
  if (state.expiresAt <= now) {
    return { ok: false, reason: "EXPIRED", attempts: state.attempts, lockedUntil: null, message: "Kode sudah kedaluwarsa. Minta kode baru." };
  }
  if (matches) return { ok: true };
  const attempts = state.attempts + 1;
  if (attempts >= OTP_POLICY.maxAttempts) {
    const lockedUntil = new Date(now.getTime() + OTP_POLICY.lockMinutes * 60_000);
    return { ok: false, reason: "LOCKED", attempts, lockedUntil, message: `Kode salah ${OTP_POLICY.maxAttempts} kali. Nomor ini dikunci ${OTP_POLICY.lockMinutes} menit.` };
  }
  return { ok: false, reason: "WRONG_CODE", attempts, lockedUntil: null, message: `Kode salah. Sisa ${OTP_POLICY.maxAttempts - attempts} percobaan.` };
}
