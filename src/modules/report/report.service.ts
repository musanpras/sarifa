import "server-only";
import type { OrderStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { wibDayRange } from "@/lib/time";
import { STATUS_LABEL } from "@/modules/order/state-machine";
import { toCsv } from "./csv";

const NOT_SOLD: OrderStatus[] = ["CANCELLED", "REJECTED", "AWAITING_PAYMENT"];

export async function dailyReport(outletId: string, dateKey: string) {
  const { start, end } = wibDayRange(dateKey);
  const orders = await db.order.findMany({
    where: { outletId, createdAt: { gte: start, lt: end } },
    select: {
      id: true,
      status: true,
      channel: true,
      paymentMethod: true,
      onlineChannel: true,
      total: true,
      refundedAmount: true,
      discount: true,
      deliverySubsidy: true,
      type: true,
    },
  });

  const byStatus = new Map<OrderStatus, number>();
  for (const o of orders) byStatus.set(o.status, (byStatus.get(o.status) ?? 0) + 1);

  const completed = orders.filter((o) => o.status === "COMPLETED");
  const net = (o: (typeof orders)[number]) => o.total - o.refundedAmount;
  const group = (key: (o: (typeof orders)[number]) => string) => {
    const m = new Map<string, { count: number; amount: number }>();
    for (const o of completed) {
      const k = key(o);
      const cur = m.get(k) ?? { count: 0, amount: 0 };
      m.set(k, { count: cur.count + 1, amount: cur.amount + net(o) });
    }
    return [...m.entries()].map(([label, v]) => ({ label, ...v })).sort((a, b) => b.amount - a.amount);
  };

  const promoOrders = orders.filter((o) => !NOT_SOLD.includes(o.status));
  const promoCost = promoOrders.reduce((s, o) => s + o.discount + o.deliverySubsidy, 0);

  const topItems = await db.orderItem.groupBy({
    by: ["name"],
    where: { order: { outletId, createdAt: { gte: start, lt: end }, status: "COMPLETED" } },
    _sum: { qty: true, lineTotal: true },
    orderBy: { _sum: { qty: "desc" } },
    take: 10,
  });

  const cash = await db.order.groupBy({
    by: ["courierId"],
    where: { outletId, type: "DELIVERY", paymentMethod: "PAY_AT_PLACE", cashReceivedAt: { gte: start, lt: end } },
    _sum: { total: true },
    _count: true,
  });
  const couriers = await db.user.findMany({ where: { id: { in: cash.map((c) => c.courierId).filter((x): x is string => !!x) } }, select: { id: true, name: true } });
  const settlements = await db.cashSettlement.findMany({ where: { outletId, date: dateKey } });

  const paymentLabel = (o: (typeof orders)[number]) =>
    o.paymentMethod === "PAY_AT_PLACE" ? (o.type === "PICKUP" ? "Bayar di kasir" : "Tunai ke kurir") : o.onlineChannel === "VA" ? "Virtual account" : "QRIS / e-wallet";

  return {
    dateKey,
    totalOrders: orders.length,
    completedCount: completed.length,
    revenue: completed.reduce((s, o) => s + net(o), 0),
    byStatus: [...byStatus.entries()].map(([status, count]) => ({ status, label: STATUS_LABEL[status], count })).sort((a, b) => b.count - a.count),
    byChannel: group((o) => (o.channel === "WEB" ? "Website" : "Aplikasi")),
    byPayment: group(paymentLabel),
    promoCost,
    promoOrders: promoOrders.filter((o) => o.discount + o.deliverySubsidy > 0).length,
    topItems: topItems.map((t) => ({ name: t.name, qty: t._sum.qty ?? 0, amount: t._sum.lineTotal ?? 0 })),
    cashByCourier: cash.map((c) => {
      const s = settlements.find((x) => x.courierId === c.courierId);
      return {
        courierId: c.courierId,
        name: couriers.find((u) => u.id === c.courierId)?.name ?? "-",
        orders: c._count,
        expected: c._sum.total ?? 0,
        settled: s?.settledAmount ?? null,
        settledAt: s?.settledAt ?? null,
      };
    }),
  };
}

export type DailyReport = Awaited<ReturnType<typeof dailyReport>>;

export function reportCsv(r: DailyReport): string {
  const rows: (string | number)[][] = [
    ["Laporan harian Sarifa", r.dateKey],
    [],
    ["Ringkasan"],
    ["Total pesanan", r.totalOrders],
    ["Pesanan selesai", r.completedCount],
    ["Penjualan bersih (Rp)", r.revenue],
    ["Biaya promo (Rp)", r.promoCost],
    [],
  ];
  rows.push(["Penjualan per kanal", "Jumlah pesanan", "Nominal (Rp)"], ...r.byChannel.map((c) => [c.label, c.count, c.amount]), []);
  rows.push(["Penjualan per metode bayar", "Jumlah pesanan", "Nominal (Rp)"], ...r.byPayment.map((c) => [c.label, c.count, c.amount]), []);
  rows.push(["Status pesanan", "Jumlah"], ...r.byStatus.map((s) => [s.label, s.count]), []);
  rows.push(["Menu terlaris", "Terjual", "Nominal (Rp)"], ...r.topItems.map((t) => [t.name, t.qty, t.amount]), []);
  rows.push(["Setoran tunai kurir", "Pesanan", "Harus disetor (Rp)", "Disetor (Rp)"], ...r.cashByCourier.map((c) => [c.name, c.orders, c.expected, c.settled ?? "Belum"]));
  return toCsv(rows);
}
