import { db } from "@/lib/db";
import { json, route } from "@/lib/http";
import { wibDateKey, wibDayRange } from "@/lib/time";
import { requireRole } from "@/modules/auth/guards";
import { staffOrder, staffOrderInclude } from "@/modules/order/staff-view";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  const user = await requireRole(["COURIER"]);
  const today = wibDateKey(new Date());
  const { start, end } = wibDayRange(today);
  const [active, done, cash, settlement] = await Promise.all([
    db.order.findMany({ where: { courierId: user.id, status: { in: ["COURIER_ASSIGNED", "OUT_FOR_DELIVERY"] } }, include: staffOrderInclude, orderBy: { assignedAt: "asc" } }),
    db.order.findMany({
      where: { courierId: user.id, updatedAt: { gte: start, lt: end }, status: { in: ["COMPLETED", "DELIVERY_FAILED"] } },
      include: staffOrderInclude,
      orderBy: { updatedAt: "desc" },
      take: 30,
    }),
    db.order.aggregate({ where: { courierId: user.id, paymentMethod: "PAY_AT_PLACE", cashReceivedAt: { gte: start, lt: end } }, _sum: { total: true }, _count: true }),
    db.cashSettlement.findUnique({ where: { courierId_date: { courierId: user.id, date: today } } }),
  ]);
  return json(
    {
      courier: { name: user.name },
      active: active.map((o) => staffOrder(o, user)),
      done: done.map((o) => staffOrder(o, user)),
      cash: { date: today, orders: cash._count, amount: cash._sum.total ?? 0, settledAmount: settlement?.settledAmount ?? null, settledAt: settlement?.settledAt?.toISOString() ?? null },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
});
