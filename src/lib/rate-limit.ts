import "server-only";
import { db } from "./db";
import { tooMany } from "./errors";

/**
 * Fixed-window rate limiter stored in Postgres (one upsert per hit). Enough for
 * UMKM traffic and avoids another paid service. Old windows are purged by the daily cron.
 */
export async function hit(key: string, limit: number, windowSeconds: number): Promise<{ ok: boolean; count: number }> {
  const windowMs = windowSeconds * 1000;
  const windowStart = new Date(Math.floor(Date.now() / windowMs) * windowMs);
  const rows = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" ("key", "windowStart", "count")
    VALUES (${key}, ${windowStart}, 1)
    ON CONFLICT ("key", "windowStart") DO UPDATE SET "count" = "RateLimit"."count" + 1
    RETURNING "count"`;
  const count = Number(rows[0]?.count ?? 0);
  return { ok: count <= limit, count };
}

export async function enforce(key: string, limit: number, windowSeconds: number, message?: string) {
  const r = await hit(key, limit, windowSeconds);
  if (!r.ok) throw tooMany(message);
}
