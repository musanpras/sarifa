import type { Metadata } from "next";
import Link from "next/link";
import { AccountPanel } from "@/components/account/account-panel";
import { EmptyState, Price } from "@/components/site/bits";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { formatPhone } from "@/lib/phone";
import { formatDateTime } from "@/lib/time";
import { requireCustomer } from "@/modules/auth/guards";
import { STATUS_LABEL } from "@/modules/order/state-machine";

export const metadata: Metadata = { title: "Akun saya", robots: { index: false } };

export default async function AccountPage() {
  const user = await requireCustomer("/akun");
  const [orders, addresses] = await Promise.all([
    db.order.findMany({
      where: { customerId: user.id },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { code: true, trackingToken: true, status: true, total: true, createdAt: true, type: true },
    }),
    db.address.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" } }),
  ]);
  return (
    <div className="pt-6 pb-12">
      <h1 className="font-display text-4xl font-semibold tracking-tight">Akun saya</h1>
      <p className="mt-1 text-sm text-muted-foreground">{formatPhone(user.phone)}</p>

      <section aria-labelledby="riwayat" className="mt-8">
        <h2 id="riwayat" className="font-display text-2xl">
          Riwayat pesanan
        </h2>
        {orders.length === 0 ? (
          <EmptyState className="mt-4" title="Belum ada pesanan" body="Pesanan yang kamu buat saat masuk akan muncul di sini.">
            <Button asChild>
              <Link href="/menu">Pesan sekarang</Link>
            </Button>
          </EmptyState>
        ) : (
          <ul className="mt-3 divide-y divide-border border-y border-border">
            {orders.map((o) => (
              <li key={o.code}>
                <Link href={`/pesanan/${o.code}?t=${o.trackingToken}`} className="flex min-h-16 items-center justify-between gap-3 py-3 hover:text-primary">
                  <span className="min-w-0">
                    <span className="ticket-code block font-mono text-sm font-semibold">{o.code}</span>
                    <span className="block text-xs text-muted-foreground">
                      {formatDateTime(o.createdAt)} · {o.type === "PICKUP" ? "Pickup" : "Delivery"} · {STATUS_LABEL[o.status]}
                    </span>
                  </span>
                  <Price amount={o.total} className="font-semibold" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <AccountPanel name={user.name} marketingConsent={user.marketingConsent} addresses={addresses.map((a) => ({ id: a.id, label: a.label, detail: a.detail, landmark: a.landmark }))} />
    </div>
  );
}
