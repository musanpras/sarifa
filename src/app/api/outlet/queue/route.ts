import { db } from "@/lib/db";
import { json, route } from "@/lib/http";
import { requirePermission } from "@/modules/auth/guards";
import { getDefaultOutlet } from "@/modules/catalog/catalog.service";
import { storeState } from "@/modules/delivery/hours";
import { sweepOverdue } from "@/modules/order/order.service";
import { ACTIVE_FOR_OUTLET } from "@/modules/order/state-machine";
import { staffOrder, staffOrderInclude } from "@/modules/order/staff-view";

export const dynamic = "force-dynamic";

/** Polled every 3 s by the outlet tablet. Runs lazy expiry for this outlet first. */
export const GET = route(async () => {
  const user = await requirePermission("order.process");
  const outlet = user.outletId ? await db.outlet.findUniqueOrThrow({ where: { id: user.outletId } }) : await getDefaultOutlet();
  const now = new Date();
  await sweepOverdue({ outletId: outlet.id }, now);
  const since = new Date(now.getTime() - 3 * 3600_000);
  const [active, recent, couriers] = await Promise.all([
    db.order.findMany({ where: { outletId: outlet.id, status: { in: ACTIVE_FOR_OUTLET } }, include: staffOrderInclude, orderBy: [{ placedAt: "asc" }, { createdAt: "asc" }] }),
    db.order.findMany({
      where: { outletId: outlet.id, status: { in: ["COMPLETED", "CANCELLED", "REJECTED", "NOT_PICKED_UP", "DELIVERY_FAILED"] }, updatedAt: { gte: since }, placedAt: { not: null } },
      include: staffOrderInclude,
      orderBy: { updatedAt: "desc" },
      take: 15,
    }),
    db.user.findMany({ where: { role: "COURIER", isActive: true, deletedAt: null, OR: [{ outletId: outlet.id }, { outletId: null }] }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  return json(
    {
      now: now.toISOString(),
      outlet: { id: outlet.id, name: outlet.name, isOpen: outlet.isOpen, isDeliveryOpen: outlet.isDeliveryOpen, state: storeState(outlet, now) },
      active: active.map((o) => staffOrder(o, user)),
      recent: recent.map((o) => staffOrder(o, user)),
      couriers,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
});
