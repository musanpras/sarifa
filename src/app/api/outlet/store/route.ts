import type { NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { json, parseBody, route } from "@/lib/http";
import { audit } from "@/modules/admin/audit";
import { requirePermission } from "@/modules/auth/guards";
import { getDefaultOutlet } from "@/modules/catalog/catalog.service";

/** Close the store or delivery temporarily (staff may do this; PRD access table). */
export const POST = route(async (req: NextRequest) => {
  const user = await requirePermission("outlet.availability");
  const input = await parseBody(req, z.object({ isOpen: z.boolean().optional(), isDeliveryOpen: z.boolean().optional() }));
  const outlet = user.outletId ? await db.outlet.findUniqueOrThrow({ where: { id: user.outletId } }) : await getDefaultOutlet();
  const updated = await db.outlet.update({ where: { id: outlet.id }, data: input });
  await audit({
    actorId: user.id,
    action: "outlet.availability",
    entity: "Outlet",
    entityId: outlet.id,
    before: { isOpen: outlet.isOpen, isDeliveryOpen: outlet.isDeliveryOpen },
    after: { isOpen: updated.isOpen, isDeliveryOpen: updated.isDeliveryOpen },
  });
  return json({ ok: true, isOpen: updated.isOpen, isDeliveryOpen: updated.isDeliveryOpen });
});
