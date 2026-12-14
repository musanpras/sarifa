import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db, type Tx } from "@/lib/db";

type Json = Prisma.InputJsonValue | null | undefined;

/** Record who changed what. Used for prices, promos, settings, refunds and roles (PRD FR-30, FR-31). */
export async function audit(entry: { actorId: string | null; action: string; entity: string; entityId?: string | null; before?: Json; after?: Json }, client: Tx | typeof db = db) {
  await client.auditLog.create({
    data: {
      actorId: entry.actorId,
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId ?? null,
      before: entry.before ?? undefined,
      after: entry.after ?? undefined,
    },
  });
}

/** Only keep the fields that actually changed, for compact audit entries. */
export function diff<T extends Record<string, unknown>>(before: T, after: Partial<T>) {
  const b: Record<string, unknown> = {};
  const a: Record<string, unknown> = {};
  for (const k of Object.keys(after)) {
    const bv = before[k];
    const av = after[k];
    if (JSON.stringify(bv) !== JSON.stringify(av)) {
      b[k] = bv instanceof Date ? bv.toISOString() : (bv ?? null);
      a[k] = av instanceof Date ? av.toISOString() : (av ?? null);
    }
  }
  return { before: b as Prisma.InputJsonValue, after: a as Prisma.InputJsonValue, changed: Object.keys(a).length > 0 };
}
