import type { Metadata } from "next";
import { PageHeader, Panel, Stat, Table } from "@/components/admin/ui";
import { Price } from "@/components/site/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { wibDateKey } from "@/lib/time";
import { adminOutletId } from "@/modules/admin/action-utils";
import { requirePanel } from "@/modules/auth/guards";
import { ADMIN_ROLES } from "@/modules/auth/permissions";
import { dailyReport } from "@/modules/report/report.service";

export const metadata: Metadata = { title: "Laporan" };
export const dynamic = "force-dynamic";

export default async function Report({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const user = await requirePanel(ADMIN_ROLES, "/admin/laporan");
  const sp = await searchParams;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") ? sp.date! : wibDateKey(new Date());
  const r = await dailyReport(await adminOutletId(user), date);

  return (
    <div>
      <PageHeader title="Laporan harian" description="Penjualan dihitung dari pesanan selesai, dikurangi refund. Tanggal mengikuti WIB.">
        <form className="flex gap-2">
          <Input type="date" name="date" defaultValue={date} aria-label="Tanggal" className="w-44" />
          <Button type="submit" variant="ink">
            Lihat
          </Button>
        </form>
        <Button asChild variant="outline">
          <a href={`/api/admin/reports/export?date=${date}`} download>
            Unduh CSV
          </a>
        </Button>
      </PageHeader>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Pesanan masuk" value={r.totalOrders} />
        <Stat label="Selesai" value={r.completedCount} />
        <Stat label="Penjualan bersih" value={<Price amount={r.revenue} />} />
        <Stat label="Biaya promo" value={<Price amount={r.promoCost} />} sub={`${r.promoOrders} pesanan`} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Breakdown title="Per kanal" rows={r.byChannel} />
        <Breakdown title="Per metode bayar" rows={r.byPayment} />
        <Panel title="Status pesanan">
          {r.byStatus.length === 0 ? (
            <p className="text-sm text-muted-foreground">Tidak ada pesanan.</p>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {r.byStatus.map((s) => (
                <li key={s.status} className="flex justify-between py-2">
                  <span>{s.label}</span>
                  <span className="tabular font-semibold">{s.count}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Menu terlaris">
          {r.topItems.length === 0 ? (
            <p className="text-sm text-muted-foreground">Belum ada penjualan selesai.</p>
          ) : (
            <ol className="divide-y divide-border text-sm">
              {r.topItems.map((t, i) => (
                <li key={t.name} className="flex items-center gap-3 py-2">
                  <span className="tabular w-5 text-muted-foreground">{i + 1}</span>
                  <span className="flex-1">{t.name}</span>
                  <span className="tabular w-12 text-right">{t.qty}×</span>
                  <Price amount={t.amount} className="w-28 text-right" />
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </div>

      <h2 className="mt-8 font-semibold">Setoran tunai kurir</h2>
      <Table className="mt-2">
        <thead>
          <tr>
            <th>Kurir</th>
            <th>Pesanan</th>
            <th className="text-right">Harus disetor</th>
            <th className="text-right">Disetor</th>
          </tr>
        </thead>
        <tbody>
          {r.cashByCourier.length === 0 ? (
            <tr>
              <td colSpan={4} className="text-muted-foreground">
                Tidak ada tunai kurir.
              </td>
            </tr>
          ) : (
            r.cashByCourier.map((c) => (
              <tr key={c.courierId ?? "none"}>
                <td>{c.name}</td>
                <td className="tabular">{c.orders}</td>
                <td className="text-right">
                  <Price amount={c.expected} />
                </td>
                <td className="text-right">{c.settled != null ? <Price amount={c.settled} /> : <span className="text-muted-foreground">Belum</span>}</td>
              </tr>
            ))
          )}
        </tbody>
      </Table>
    </div>
  );
}

function Breakdown({ title, rows }: { title: string; rows: { label: string; count: number; amount: number }[] }) {
  const total = rows.reduce((s, r) => s + r.amount, 0);
  return (
    <Panel title={title}>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Belum ada penjualan selesai.</p>
      ) : (
        <ul className="space-y-3 text-sm">
          {rows.map((r) => (
            <li key={r.label}>
              <div className="flex justify-between">
                <span>
                  {r.label} <span className="text-muted-foreground">· {r.count} pesanan</span>
                </span>
                <Price amount={r.amount} className="font-semibold" />
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-muted">
                <div className="h-full rounded-full bg-primary" style={{ width: `${total ? Math.round((r.amount / total) * 100) : 0}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
