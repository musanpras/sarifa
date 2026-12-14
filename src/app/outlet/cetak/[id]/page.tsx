import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/staff/print-button";
import { db } from "@/lib/db";
import { formatRupiah } from "@/lib/money";
import { formatPhone } from "@/lib/phone";
import { formatDateTime, formatTime } from "@/lib/time";
import { requirePanel } from "@/modules/auth/guards";
import { canSeeCustomerContact, OUTLET_PANEL_ROLES } from "@/modules/auth/permissions";

export const metadata: Metadata = { title: "Cetak pesanan", robots: { index: false, follow: false } };

type Opt = { group: string; choice: string };

/**
 * Kitchen / counter ticket for 58 mm or 80 mm thermal printers.
 * Uses the browser print dialog: pick the thermal printer and paper size there.
 */
export default async function PrintTicket({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ w?: string }> }) {
  const { id } = await params;
  const { w } = await searchParams;
  const user = await requirePanel(OUTLET_PANEL_ROLES, `/outlet/cetak/${id}`);
  const o = await db.order.findUnique({ where: { id }, include: { items: true, outlet: { select: { name: true, address: true } }, courier: { select: { name: true } } } });
  if (!o || (user.role !== "SUPER_ADMIN" && user.outletId !== o.outletId)) notFound();
  const width = w === "80" ? 80 : 58;
  const contact = canSeeCustomerContact(user.role, user.id, o);
  const payment =
    o.paymentStatus === "PAID"
      ? o.paymentMethod === "ONLINE"
        ? "LUNAS (online)"
        : "LUNAS"
      : o.paymentMethod === "PAY_AT_PLACE"
        ? o.type === "DELIVERY"
          ? "TUNAI KE KURIR"
          : "BAYAR DI KASIR"
        : o.paymentStatus;

  return (
    <>
      <style>{`
        @page { size: ${width}mm auto; margin: 0; }
        .ticket { width: ${width}mm; padding: 3mm ${width === 58 ? 2 : 4}mm; font-family: ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace; font-size: ${width === 58 ? 11 : 12.5}px; line-height: 1.35; color: #000; background: #fff; }
        .ticket hr { border: 0; border-top: 1px dashed #000; margin: 2mm 0; }
        .ticket .row { display: flex; justify-content: space-between; gap: 2mm; }
        .ticket .row > span:last-child { white-space: nowrap; }
        .ticket .big { font-size: 1.6em; font-weight: 700; letter-spacing: 0.04em; }
        @media print { body { background: #fff !important; } .no-print { display: none !important; } .ticket { margin: 0; } }
        @media screen { .ticket { margin: 16px auto; box-shadow: 0 1px 4px rgb(0 0 0 / 0.15); } }
      `}</style>
      <div className="no-print sticky top-0 flex flex-wrap items-center justify-center gap-2 border-b border-border bg-card px-4 py-3">
        <a
          href={`?w=58`}
          aria-current={width === 58 ? "true" : undefined}
          className={`inline-flex h-11 items-center rounded-lg border px-4 text-sm font-semibold ${width === 58 ? "border-foreground bg-foreground text-background" : "border-input"}`}
        >
          58 mm
        </a>
        <a
          href={`?w=80`}
          aria-current={width === 80 ? "true" : undefined}
          className={`inline-flex h-11 items-center rounded-lg border px-4 text-sm font-semibold ${width === 80 ? "border-foreground bg-foreground text-background" : "border-input"}`}
        >
          80 mm
        </a>
        <PrintButton />
      </div>

      <div className="ticket">
        <div style={{ textAlign: "center" }}>
          <div style={{ fontWeight: 700, fontSize: "1.2em" }}>{o.outlet.name.toUpperCase()}</div>
          <div>{o.outlet.address}</div>
        </div>
        <hr />
        <div style={{ textAlign: "center" }}>
          <div>{o.type === "DELIVERY" ? "ANTAR" : "AMBIL DI OUTLET"}</div>
          <div className="big">{o.code.slice(-4)}</div>
          <div>{o.code}</div>
          {o.scheduledAt ? <div style={{ fontWeight: 700 }}>JADWAL {formatTime(o.scheduledAt)} WIB</div> : null}
        </div>
        <hr />
        <div>Masuk: {formatDateTime(o.placedAt ?? o.createdAt)}</div>
        <div>Nama: {o.contactName}</div>
        {contact && o.contactPhone ? <div>HP: {formatPhone(o.contactPhone)}</div> : null}
        {o.type === "DELIVERY" && contact && o.addressDetail ? (
          <div>
            Alamat: {o.addressDetail}
            {o.addressLandmark ? ` (patokan: ${o.addressLandmark})` : ""}
          </div>
        ) : null}
        {o.courier ? <div>Kurir: {o.courier.name}</div> : null}
        <hr />
        {o.items.map((i) => (
          <div key={i.id} style={{ marginBottom: "1.5mm" }}>
            <div className="row">
              <span>
                <b>{i.qty}x</b> {i.name}
              </span>
              <span>{formatRupiah(i.lineTotal)}</span>
            </div>
            {(i.options as Opt[]).map((op) => (
              <div key={`${op.group}-${op.choice}`} style={{ paddingLeft: "4mm" }}>
                - {op.choice}
              </div>
            ))}
            {i.note ? <div style={{ paddingLeft: "4mm", fontWeight: 700 }}>* {i.note}</div> : null}
          </div>
        ))}
        {o.notes ? (
          <>
            <hr />
            <div style={{ fontWeight: 700 }}>Catatan: {o.notes}</div>
          </>
        ) : null}
        <hr />
        <Line label="Subtotal" value={o.subtotal} />
        {o.discount ? <Line label={`Diskon${o.voucherCode ? ` (${o.voucherCode})` : ""}`} value={-o.discount} /> : null}
        {o.tax ? <Line label="Pajak" value={o.tax} /> : null}
        {o.serviceFee ? <Line label="Biaya layanan" value={o.serviceFee} /> : null}
        {o.type === "DELIVERY" ? <Line label="Ongkir" value={o.deliveryFee - o.deliverySubsidy} /> : null}
        <div className="row" style={{ fontWeight: 700, fontSize: "1.15em", marginTop: "1mm" }}>
          <span>TOTAL</span>
          <span>{formatRupiah(o.total)}</span>
        </div>
        <div style={{ textAlign: "center", marginTop: "2mm", fontWeight: 700 }}>{payment}</div>
        <hr />
        <div style={{ textAlign: "center" }}>Terima kasih</div>
      </div>
    </>
  );
}

function Line({ label, value }: { label: string; value: number }) {
  return (
    <div className="row">
      <span>{label}</span>
      <span>{value < 0 ? `-${formatRupiah(-value)}` : formatRupiah(value)}</span>
    </div>
  );
}
