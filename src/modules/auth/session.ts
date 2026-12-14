import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { hmac, randomToken } from "@/lib/crypto";
import type { Role } from "@/generated/prisma/enums";

export const SESSION_COOKIE = "sarifa_session";
export const GUEST_COOKIE = "sarifa_guest";

const CUSTOMER_TTL_DAYS = 30;
const STAFF_TTL_DAYS = 7;
const GUEST_TTL_HOURS = 12;

export type SessionUser = {
  id: string;
  name: string;
  role: Role;
  phone: string | null;
  email: string | null;
  outletId: string | null;
  mustChangePassword: boolean;
  marketingConsent: boolean;
};

function cookieOptions(expires: Date) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    expires,
  };
}

export async function createSession(user: { id: string; role: Role }, userAgent?: string | null) {
  const token = randomToken(32);
  const days = user.role === "CUSTOMER" ? CUSTOMER_TTL_DAYS : STAFF_TTL_DAYS;
  const expiresAt = new Date(Date.now() + days * 86_400_000);
  await db.session.create({
    data: { userId: user.id, tokenHash: hmac(token), expiresAt, userAgent: userAgent?.slice(0, 200) ?? null },
  });
  (await cookies()).set(SESSION_COOKIE, token, cookieOptions(expiresAt));
}

/** The signed-in user for this request, or null. Cached per request. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await db.session.findUnique({
    where: { tokenHash: hmac(token) },
    include: {
      user: {
        select: { id: true, name: true, role: true, phone: true, email: true, outletId: true, mustChangePassword: true, marketingConsent: true, isActive: true, deletedAt: true },
      },
    },
  });
  if (!session || session.expiresAt < new Date() || !session.user.isActive || session.user.deletedAt) return null;
  const { isActive: _a, deletedAt: _d, ...user } = session.user;
  return user;
});

export async function destroySession() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { tokenHash: hmac(token) } });
  store.delete(SESSION_COOKIE);
}

export async function destroyAllSessions(userId: string) {
  await db.session.deleteMany({ where: { userId } });
}

/** Guest checkout: remember that this browser verified `phone` with OTP. */
export async function createGuestVerification(phone: string) {
  const token = randomToken(24);
  const expiresAt = new Date(Date.now() + GUEST_TTL_HOURS * 3_600_000);
  await db.phoneVerification.create({ data: { phone, tokenHash: hmac(token), expiresAt } });
  (await cookies()).set(GUEST_COOKIE, token, cookieOptions(expiresAt));
}

export const getVerifiedGuestPhone = cache(async (): Promise<string | null> => {
  const token = (await cookies()).get(GUEST_COOKIE)?.value;
  if (!token) return null;
  const v = await db.phoneVerification.findUnique({ where: { tokenHash: hmac(token) } });
  if (!v || v.expiresAt < new Date()) return null;
  return v.phone;
});
