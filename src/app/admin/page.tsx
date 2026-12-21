import Link from "next/link";
import { Price } from "@/components/site/bits";
import { PageHeader, Panel, Stat } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { wibDateKey } from "@/lib/time";
import { adminOutletId } from "@/modules/admin/action-utils";
import { requirePanel } from "@/modules/auth/guards";
import { ADMIN_ROLES } from "@/modules/auth/permissions";
import { PLACEHOLDER_COORDS } from "@/modules/catalog/outlet-settings";
import { isMidtransConfigured } from "@/modules/payment/midtrans";
import { dailyReport } from "@/modules/report/report.service";
import { ACTIVE_FOR_OUTLET, STATUS_LABEL } from "@/modules/order/state-machine";

export const dynamic = "force-dynamic";

export default async function AdminHome() {
  const user = await requirePanel(ADMIN_ROLES, "/admin");
  const outletId = await adminOutletId(user);
  const today = wibDateKey(new Date());
  const [report, outlet, active, refunds, sampleItems] = await Promise.all([
    dailyReport(outletId, today),
    db.outlet.findUniqueOrThrow({ where: { id: outletId } }),
    db.order.groupBy({ by: ["status"], where: { outletId, status: { in: ACTIVE_FOR_OUTLET } }, _count: true }),
    db.order.count({ where: { outletId, paymentStatus: "REFUND_REQUIRED" } }),
    db.menuItem.count({ where: { outletId, isActive: true, name: { contains: "(CONTOH)" } } }),
  ]);

  const e = env();
  const setup = [
    {
      done: !(outlet.lat === PLACEHOLDER_COORDS.lat && outlet.lng === PLACEHOLDER_COORDS.lng),
      label: "Koordinat outlet diisi titik asli",
      hint: "Dipakai untuk radius dan jarak delivery.",
      href: "/admin/pengaturan",
    },
    { done: isMidtransConfigured(), label: "Kunci Midtrans terpasang", hint: "Tanpa kunci, pembayaran online disembunyikan dan pelanggan hanya bisa bayar di tempat." },
    { done: e.MESSAGING_PROVIDER === "fonnte" && !!e.FONNTE_TOKEN, label: "Pengirim WhatsApp aktif", hint: "Saat ini OTP dan notifikasi hanya tercatat di log server." },
    {
      done: !!e.NEXT_PUBLIC_WHATSAPP_CS && e.NEXT_PUBLIC_WHATSAPP_CS !== "6281234567890" && !e.WHATSAPP_CS_TEMPORARY,
      label: e.WHATSAPP_CS_TEMPORARY ? "Ganti nomor WhatsApp CS sementara" : "Nomor WhatsApp CS diisi",
      hint: e.WHATSAPP_CS_TEMPORARY
        ? "Nomor CS sekarang masih nomor pribadi sementara. Ganti NEXT_PUBLIC_WHATSAPP_CS di Vercel ke nomor Sarifa, hapus WHATSAPP_CS_TEMPORARY, lalu redeploy."
        : "Tampil di footer dan halaman pesanan.",
    },
    { done: !!outlet.photoUrl, label: "Foto outlet diunggah", href: "/admin/pengaturan" },
    { done: sampleItems === 0, label: "Menu contoh diganti menu asli", hint: sampleItems ? `${sampleItems} menu masih bertanda (CONTOH).` : undefined, href: "/admin/menu" },
  ];
  const pending = setup.filter((s) => !s.done);

  return (
    <div>
      <PageHeader title="Ringkasan hari ini" description={`${outlet.name} · ${today}`}>
        <Button asChild variant="outline">
          <Link href="/admin/laporan">Laporan lengkap</Link>
        </Button>
      </PageHeader>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Pesanan masuk" value={report.totalOrders} />
        <Stat label="Selesai" value={report.completedCount} />
        <Stat label="Penjualan bersih" value={<Price amount={report.revenue} />} sub="Pesanan selesai, dikurangi refund" />
        <Stat label="Biaya promo" value={<Price amount={report.promoCost} />} sub={`${report.promoOrders} pesanan pakai promo`} />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Panel
          title="Pesanan berjalan"
          actions={
            <Link href="/outlet" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary">
              Buka antrean
            </Link>
          }
        >
          {active.length === 0 ? (
            <p className="text-sm text-muted-foreground">Tidak ada pesanan aktif.</p>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {active.map((a) => (
                <li key={a.status} className="flex justify-between py-2">
                  <span>{STATUS_LABEL[a.status]}</span>
                  <span className="tabular font-semibold">{a._count}</span>
                </li>
              ))}
            </ul>
          )}
          {refunds > 0 ? (
            <Link href="/admin/pesanan?status=refund" className="mt-3 flex min-h-11 items-center justify-between rounded-lg bg-cabai-soft px-3 text-sm font-semibold text-destructive">
              {refunds} pesanan perlu refund <span aria-hidden>→</span>
            </Link>
          ) : null}
        </Panel>

        <Panel title="Persiapan rilis" description={pending.length ? `${setup.length - pending.length} dari ${setup.length} selesai` : "Semua siap"}>
          <ul className="space-y-2">
            {setup.map((s) => (
              <li key={s.label} className="flex gap-3 text-sm">
                <span aria-hidden className={`mt-1 size-2.5 shrink-0 rounded-full ${s.done ? "bg-daun" : "bg-kunyit"}`} />
                <div>
                  <p className={s.done ? "text-muted-foreground" : "font-semibold"}>
                    {s.href && !s.done ? (
                      <Link href={s.href} className="underline underline-offset-2">
                        {s.label}
                      </Link>
                    ) : (
                      s.label
                    )}
                    <span className="sr-only">{s.done ? " (selesai)" : " (belum)"}</span>
                  </p>
                  {!s.done && s.hint ? <p className="text-xs text-muted-foreground">{s.hint}</p> : null}
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      {report.topItems.length > 0 ? (
        <Panel title="Terlaris hari ini" className="mt-4">
          <ol className="divide-y divide-border text-sm">
            {report.topItems.slice(0, 5).map((t, i) => (
              <li key={t.name} className="flex items-center gap-3 py-2">
                <span className="tabular w-5 text-muted-foreground">{i + 1}</span>
                <span className="flex-1">{t.name}</span>
                <span className="tabular w-16 text-right">{t.qty}×</span>
                <Price amount={t.amount} className="w-28 text-right" />
              </li>
            ))}
          </ol>
        </Panel>
      ) : null}
    </div>
  );
}
