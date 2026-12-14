import type { Metadata } from "next";
import Link from "next/link";
import type { Prisma } from "@/generated/prisma/client";
import { Price } from "@/components/site/bits";
import { PageHeader, PaymentPill, Pill, Select, Table } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { db } from "@/lib/db";
import { normalizePhone } from "@/lib/phone";
import { formatDateTime, wibDayRange } from "@/lib/time";
import { adminOutletId } from "@/modules/admin/action-utils";
import { requirePanel } from "@/modules/auth/guards";
import { ADMIN_ROLES } from "@/modules/auth/permissions";
import { ACTIVE_FOR_OUTLET, STATUS_LABEL } from "@/modules/order/state-machine";

export const metadata: Metadata = { title: "Pesanan" };
export const dynamic = "force-dynamic";

const PAGE = 50;
const FILTERS = {
  all: { label: "Semua", where: {} },
  active: { label: "Berjalan", where: { status: { in: ACTIVE_FOR_OUTLET } } },
  unpaid: { label: "Menunggu bayar", where: { status: "AWAITING_PAYMENT" } },
  refund: { label: "Perlu refund", where: { paymentStatus: "REFUND_REQUIRED" } },
  done: { label: "Selesai", where: { status: "COMPLETED" } },
  failed: { label: "Batal / gagal", where: { status: { in: ["CANCELLED", "REJECTED", "NOT_PICKED_UP", "DELIVERY_FAILED"] } } },
} satisfies Record<string, { label: string; where: Prisma.OrderWhereInput }>;
type FilterKey = keyof typeof FILTERS;

export default async function AdminOrders({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; date?: string; page?: string }> }) {
  const user = await requirePanel(ADMIN_ROLES, "/admin/pesanan");
  const sp = await searchParams;
  const outletId = await adminOutletId(user);
  const status: FilterKey = sp.status && sp.status in FILTERS ? (sp.status as FilterKey) : "all";
  const page = Math.max(1, Number(sp.page) || 1);
  const q = sp.q?.trim() ?? "";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") ? sp.date! : "";

  const where: Prisma.OrderWhereInput = { outletId, ...FILTERS[status].where };
  if (q) {
    const phone = normalizePhone(q);
    where.OR = [{ code: { contains: q.toUpperCase() } }, { contactName: { contains: q, mode: "insensitive" } }, ...(phone ? [{ contactPhone: phone }] : [])];
  }
  if (date) {
    const { start, end } = wibDayRange(date);
    where.createdAt = { gte: start, lt: end };
  }
  const [orders, count] = await Promise.all([
    db.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: PAGE,
      skip: (page - 1) * PAGE,
      select: { id: true, code: true, contactName: true, type: true, status: true, paymentMethod: true, paymentStatus: true, total: true, createdAt: true, channel: true },
    }),
    db.order.count({ where }),
  ]);
  const pages = Math.max(1, Math.ceil(count / PAGE));
  const qs = (p: number) => {
    const u = new URLSearchParams();
    if (q) u.set("q", q);
    if (status !== "all") u.set("status", status);
    if (date) u.set("date", date);
    if (p > 1) u.set("page", String(p));
    const s = u.toString();
    return s ? `?${s}` : "";
  };

  return (
    <div>
      <PageHeader title="Pesanan" description={`${count} pesanan ditemukan`} />
      <form className="grid gap-2 sm:grid-cols-[1fr_180px_170px_auto]" role="search">
        <Input name="q" defaultValue={q} placeholder="Kode, nama, atau nomor HP" aria-label="Cari pesanan" />
        <Select name="status" defaultValue={status} aria-label="Filter status">
          {Object.entries(FILTERS).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </Select>
        <Input type="date" name="date" defaultValue={date} aria-label="Tanggal" />
        <Button type="submit" variant="ink">
          Cari
        </Button>
      </form>

      <Table className="mt-4">
        <thead>
          <tr>
            <th>Kode</th>
            <th>Waktu</th>
            <th>Pelanggan</th>
            <th>Jenis</th>
            <th>Status</th>
            <th>Bayar</th>
            <th className="text-right">Total</th>
          </tr>
        </thead>
        <tbody>
          {orders.length === 0 ? (
            <tr>
              <td colSpan={7} className="py-10 text-center text-muted-foreground">
                Tidak ada pesanan yang cocok.
              </td>
            </tr>
          ) : (
            orders.map((o) => (
              <tr key={o.id} className="hover:bg-muted/50">
                <td>
                  <Link href={`/admin/pesanan/${o.id}`} className="font-mono font-semibold text-primary underline-offset-2 hover:underline">
                    {o.code}
                  </Link>
                </td>
                <td className="whitespace-nowrap text-muted-foreground">{formatDateTime(o.createdAt)}</td>
                <td>{o.contactName}</td>
                <td>
                  {o.type === "DELIVERY" ? "Antar" : "Ambil"}
                  {o.channel === "APP" ? " · App" : ""}
                </td>
                <td>
                  <Pill tone={o.status === "COMPLETED" ? "ok" : ACTIVE_FOR_OUTLET.includes(o.status) ? "ink" : o.status === "AWAITING_PAYMENT" ? "warn" : "plain"}>{STATUS_LABEL[o.status]}</Pill>
                </td>
                <td>
                  <PaymentPill method={o.paymentMethod} status={o.paymentStatus} />
                </td>
                <td className="text-right">
                  <Price amount={o.total} />
                </td>
              </tr>
            ))
          )}
        </tbody>
      </Table>

      {pages > 1 ? (
        <nav aria-label="Halaman" className="mt-4 flex items-center justify-between text-sm">
          {page > 1 ? (
            <Button asChild variant="outline">
              <Link href={`/admin/pesanan${qs(page - 1)}`}>Sebelumnya</Link>
            </Button>
          ) : (
            <span />
          )}
          <span className="text-muted-foreground">
            Halaman {page} dari {pages}
          </span>
          {page < pages ? (
            <Button asChild variant="outline">
              <Link href={`/admin/pesanan${qs(page + 1)}`}>Berikutnya</Link>
            </Button>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </div>
  );
}
