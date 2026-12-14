import type { NextRequest } from "next/server";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { unauthorized } from "@/lib/errors";
import { json, parseBody, route } from "@/lib/http";
import { getSessionUser } from "@/modules/auth/session";

const storedLine = z.object({
  key: z.string().max(400),
  itemId: z.string().max(40),
  choiceIds: z.array(z.string().max(40)).max(30),
  qty: z.number().int().min(1).max(50),
  note: z.string().max(140),
  name: z.string().max(120),
  optionsLabel: z.string().max(400),
  unitPrice: z.number().int().nonnegative(),
  imageUrl: z.string().max(500).nullable(),
});

export const GET = route(async () => {
  const user = await getSessionUser();
  if (!user || user.role !== "CUSTOMER") throw unauthorized();
  const c = await db.cart.findUnique({ where: { userId: user.id } });
  return json({ lines: (c?.items as unknown[]) ?? [] });
});

export const PUT = route(async (req: NextRequest) => {
  const user = await getSessionUser();
  if (!user || user.role !== "CUSTOMER") throw unauthorized();
  const { lines } = await parseBody(req, z.object({ lines: z.array(storedLine).max(40) }));
  const items = lines as unknown as Prisma.InputJsonValue;
  await db.cart.upsert({ where: { userId: user.id }, create: { userId: user.id, items }, update: { items } });
  return json({ ok: true });
});
