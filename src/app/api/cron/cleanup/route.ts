import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { json, route } from "@/lib/http";
import { unauthorized } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { sweepOverdue } from "@/modules/order/order.service";

export const dynamic = "force-dynamic";

/** Daily Vercel Cron: expire stragglers no one polled, and purge expired auth rows. */
export const GET = route(async (req: NextRequest) => {
  const secret = env().CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) throw unauthorized();
  const now = new Date();
  const dayAgo = new Date(now.getTime() - 86_400_000);
  let swept = 0;
  for (let i = 0; i < 20; i++) {
    const n = await sweepOverdue({}, now);
    swept += n;
    if (n < 100) break;
  }
  const [otp, sessions, guests, limits] = await Promise.all([
    db.otpCode.deleteMany({ where: { createdAt: { lt: dayAgo } } }),
    db.session.deleteMany({ where: { expiresAt: { lt: now } } }),
    db.phoneVerification.deleteMany({ where: { expiresAt: { lt: now } } }),
    db.rateLimit.deleteMany({ where: { windowStart: { lt: dayAgo } } }),
  ]);
  const result = { swept, otp: otp.count, sessions: sessions.count, guests: guests.count, rateLimits: limits.count };
  logger.info("daily cleanup", result);
  return json(result);
});
