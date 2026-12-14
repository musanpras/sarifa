import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Field, SubmitButton } from "@/components/admin/action-form";
import { PageHeader, Panel, PaymentPill, Pill } from "@/components/admin/ui";
import { Price } from "@/components/site/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { db } from "@/lib/db";
import { formatRupiah } from "@/lib/money";
import { formatPhone } from "@/lib/phone";
import { formatDateTime } from "@/lib/time";
import { adminCancelOrder, recordRefund } from "@/modules/admin/order.actions";
import { requirePanel } from "@/modules/auth/guards";
import { ADMIN_ROLES, can, ROLE_LABEL } from "@/modules/auth/permissions";
import { STATUS_LABEL, TRANSITIONS } from "@/modules/order/state-machine";

export const metadata: Metadata = { title: "Detail pesanan" };
export const dynamic = "force-dynamic";

type Opt = { group: string; choice: string; extraPrice?: number };

export default async function AdminOrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePanel(ADMIN_ROLES, `/admin/pesanan/${id}`);
  const o = await db.order.findUnique({
    where: { id },
    include: {
      items: true,
      events: { orderBy: { createdAt: "asc" }, include: { actor: { select: { name: true, role: true } } } },
      payments: { orderBy: { createdAt: "desc" } },
      courier: { select: { name: true } },
    },
  });
  if (!o || (user.role !== "SUPER_ADMIN" && o.outletId !== user.outletId)) notFound();

  const canCancel = can(user.role, "order.adminCancel") && TRANSITIONS[o.status].some((r) => r.to === "CANCELLED" && r.actors.includes(user.role) && (!r.type || r.type === o.type));
  const remaining = o.total - o.refundedAmount;
  const canRefund =
    can(user.role, "order.refund") &&
    o.paymentMethod === "ONLINE" &&
    ["PAID", "REFUND_REQUIRED", "PARTIALLY_REFUNDED"].includes(o.paymentStatus) &&
    ["COMPLETED", "CANCELLED", "REJECTED", "DELIVERY_FAILED", "NOT_PICKED_UP"].includes(o.status);
  const lastPayment = o.payments[0];

  return (
    <div>
      <Link href="/admin/pesanan" className="inline-flex min-h-11 items-center text-sm font-semibold text-muted-foreground hover:text-foreground">
        ← Semua pesanan
      </Link>
      <PageHeader title={o.code} description={`Dibuat ${formatDateTime(o.createdAt)} · ${o.channel === "WEB" ? "Website" : "Aplikasi"}`}>
        <Pill tone="ink">{STATUS_LABEL[o.status]}</Pill>
        <PaymentPill method={o.paymentMethod} status={o.paymentStatus} />
        <Button asChild variant="outline">
          <a href={`/outlet/cetak/${o.id}`} target="_blank" rel="noopener">
            Cetak
          </a>
        </Button>
      </PageHeader>

      <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
        <div className="space-y-4">
          <Panel title="Item">
            <ul className="divide-y divide-border text-sm">
              {o.items.map((i) => (
                <li key={i.id} className="flex gap-3 py-2">
                  <span className="tabular w-8 font-semibold">{i.qty}×</span>
                  <div className="flex-1">
                    <p className="font-medium">{i.name}</p>
                    {(i.options as Opt[]).length ? <p className="text-muted-foreground">{(i.options as Opt[]).map((op) => op.choice).join(" · ")}</p> : null}
                    {i.note ? <p className="text-primary">Catatan: {i.note}</p> : null}
                  </div>
                  <Price amount={i.lineTotal} />
                </li>
              ))}
            </ul>
            <dl className="mt-3 space-y-1 border-t border-border pt-3 text-sm">
              <Row label="Subtotal" value={o.subtotal} />
              {o.discount ? <Row label={`Diskon ${o.voucherCode ?? ""}`} value={-o.discount} /> : null}
              {o.tax ? <Row label="Pajak" value={o.tax} /> : null}
              {o.serviceFee ? <Row label="Biaya layanan" value={o.serviceFee} /> : null}
              {o.type === "DELIVERY" ? <Row label="Ongkir" value={o.deliveryFee} /> : null}
              {o.deliverySubsidy ? <Row label="Subsidi ongkir" value={-o.deliverySubsidy} /> : null}
              <div className="flex justify-between pt-1 text-base font-bold">
                <dt>Total</dt>
                <dd>
                  <Price amount={o.total} />
                </dd>
              </div>
              {o.refundedAmount ? <Row label="Sudah direfund" value={-o.refundedAmount} /> : null}
            </dl>
            {o.notes ? <p className="mt-3 rounded-md bg-kunyit-soft px-3 py-2 text-sm">Catatan pesanan: {o.notes}</p> : null}
          </Panel>

          <Panel title="Riwayat status">
            <ol className="space-y-3 text-sm">
              {o.events.map((e) => (
                <li key={e.id} className="grid grid-cols-[120px_1fr] gap-3">
                  <span className="tabular text-muted-foreground">{formatDateTime(e.createdAt)}</span>
                  <div>
                    <p className="font-medium">
                      {e.fromStatus && e.fromStatus !== e.toStatus ? `${STATUS_LABEL[e.fromStatus]} → ` : ""}
                      {STATUS_LABEL[e.toStatus]}
                    </p>
                    {e.note ? <p className="text-muted-foreground">{e.note}</p> : null}
                    <p className="text-xs text-muted-foreground">{e.actor ? `${e.actor.name} (${ROLE_LABEL[e.actor.role]})` : "Sistem"}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Panel>
        </div>

        <div className="space-y-4">
          <Panel title="Pelanggan">
            <dl className="space-y-2 text-sm">
              <Info label="Nama" value={o.contactName} />
              <Info label="WhatsApp" value={formatPhone(o.contactPhone)} />
              <Info label="Akun" value={o.customerId ? "Member" : "Tamu"} />
              <Info label="Jenis" value={o.type === "DELIVERY" ? "Antar kurir" : "Ambil di outlet"} />
              {o.scheduledAt ? <Info label="Jadwal" value={formatDateTime(o.scheduledAt)} /> : null}
              {o.type === "DELIVERY" ? (
                <>
                  <Info label="Alamat" value={`${o.addressDetail ?? "-"}${o.addressLandmark ? ` (patokan: ${o.addressLandmark})` : ""}`} />
                  {o.distanceKm != null ? <Info label="Jarak" value={`${o.distanceKm.toFixed(1)} km`} /> : null}
                  <Info label="Kurir" value={o.courier?.name ?? "Belum ditugaskan"} />
                </>
              ) : null}
              {o.cancelReason ? <Info label="Alasan batal" value={o.cancelReason} /> : null}
              {o.failReason ? <Info label="Alasan gagal" value={o.failReason} /> : null}
            </dl>
          </Panel>

          <Panel title="Pembayaran">
            <dl className="space-y-2 text-sm">
              <Info
                label="Metode"
                value={
                  o.paymentMethod === "PAY_AT_PLACE" ? (o.type === "PICKUP" ? "Bayar di kasir" : "Tunai ke kurir") : o.onlineChannel === "VA" ? "Online, virtual account" : "Online, QRIS / e-wallet"
                }
              />
              {o.paidAt ? <Info label="Dibayar" value={formatDateTime(o.paidAt)} /> : null}
              {lastPayment?.method ? <Info label="Kanal Midtrans" value={lastPayment.method} /> : null}
              {lastPayment?.providerRef ? <Info label="ID transaksi" value={lastPayment.providerRef} mono /> : null}
            </dl>
            {o.paymentStatus === "REFUND_REQUIRED" ? (
              <p className="mt-3 rounded-md bg-cabai-soft px-3 py-2 text-sm text-destructive">Kembalikan dana dari dashboard Midtrans, lalu catat di bawah agar pelanggan diberi tahu.</p>
            ) : null}
          </Panel>

          {canRefund ? (
            <Panel title="Catat refund" description={`Sisa yang bisa direfund ${formatRupiah(remaining)}`}>
              <ActionForm action={recordRefund.bind(null, o.id)} className="space-y-3" resetOnSuccess>
                <Field label="Nominal (Rp)" name="amount">
                  <Input id="amount" name="amount" inputMode="numeric" defaultValue={String(remaining)} required />
                </Field>
                <Field label="Alasan" name="reason">
                  <Textarea id="reason" name="reason" maxLength={200} required placeholder="Contoh: pesanan ditolak, stok habis" />
                </Field>
                <SubmitButton className="w-full">Catat refund</SubmitButton>
              </ActionForm>
            </Panel>
          ) : null}

          {canCancel ? (
            <Panel title="Batalkan pesanan" description="Pelanggan diberi tahu lewat WhatsApp. Pembayaran online yang sudah masuk ditandai perlu refund.">
              <ActionForm action={adminCancelOrder.bind(null, o.id)} className="space-y-3">
                <Field label="Alasan" name="reason" id="reason-cancel">
                  <Textarea id="reason-cancel" name="reason" maxLength={200} required />
                </Field>
                <SubmitButton variant="destructive" className="w-full">
                  Batalkan pesanan
                </SubmitButton>
              </ActionForm>
            </Panel>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="tabular">{value < 0 ? `-${formatRupiah(-value)}` : formatRupiah(value)}</dd>
    </div>
  );
}

function Info({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="grid grid-cols-[110px_1fr] gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={mono ? "break-all font-mono text-xs" : ""}>{value}</dd>
    </div>
  );
}
