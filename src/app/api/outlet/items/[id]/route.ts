import type { NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { notFound } from "@/lib/errors";
import { json, parseBody, route } from "@/lib/http";
import { assertOutletScope, requirePermission } from "@/modules/auth/guards";

/** Mark a menu item (or one option choice) sold out / available. Takes effect on the next customer read. */
export const POST = route(async (req: NextRequest, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requirePermission("outlet.availability");
  const { id } = await ctx.params;
  const input = await parseBody(req, z.object({ isAvailable: z.boolean(), kind: z.enum(["item", "choice"]).default("item") }));
  if (input.kind === "choice") {
    const choice = await db.optionChoice.findUnique({ where: { id }, include: { group: { include: { menuItem: { select: { outletId: true } } } } } });
    if (!choice) throw notFound();
    assertOutletScope(user, choice.group.menuItem.outletId);
    await db.optionChoice.update({ where: { id }, data: { isAvailable: input.isAvailable } });
  } else {
    const item = await db.menuItem.findUnique({ where: { id } });
    if (!item) throw notFound();
    assertOutletScope(user, item.outletId);
    await db.menuItem.update({ where: { id }, data: { isAvailable: input.isAvailable } });
  }
  return json({ ok: true });
});
