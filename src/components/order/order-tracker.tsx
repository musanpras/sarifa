"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { PriceSummary } from "@/components/checkout/price-summary";
import { Notice, Price } from "@/components/site/bits";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api-client";
import { site, whatsappLink } from "@/lib/site";
import { formatDateTime, formatTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { PublicOrder } from "@/modules/order/public";
import { STATUS_LABEL } from "@/modules/order/state-machine";

const POLL_MS = 4000;

function headline(o: PublicOrder): { title: string; body: string } {
  const pickup = o.type === "PICKUP";
  switch (o.status) {
    case "AWAITING_PAYMENT":
      return { title: "Menunggu pembayaran", body: o.paymentDueAt ? `Selesaikan pembayaran sebelum ${formatTime(o.paymentDueAt)} WIB, atau pesanan batal otomatis.` : "Selesaikan pembayaran." };
    case "PLACED":
      return { title: "Pesanan masuk ke outlet", body: "Menunggu outlet menerima pesananmu. Biasanya kurang dari 3 menit." };
    case "ACCEPTED":
      return { title: "Diterima outlet", body: "Pesananmu segera disiapkan." };
    case "PREPARING":
      return { title: "Sedang disiapkan", body: pickup ? "Dapur sedang menyiapkan pesananmu." : "Dapur sedang menyiapkan pesananmu, lalu kurir berangkat." };
    case "READY_FOR_PICKUP":
      return { title: "Siap diambil", body: "Tunjukkan kode pesanan ini di kasir Sarifa." };
    case "COURIER_ASSIGNED":
      return { title: "Kurir ditugaskan", body: o.courierName ? `${o.courierName} akan mengantar pesananmu.` : "Kurir segera berangkat." };
    case "OUT_FOR_DELIVERY":
      return { title: "Dalam pengantaran", body: "Kurir Sarifa sedang menuju alamatmu." };
    case "COMPLETED":
      return { title: "Selesai", body: "Terima kasih sudah memesan di Sarifa." };
    case "CANCELLED":
      return { title: "Dibatalkan", body: o.cancelReason ?? "Pesanan dibatalkan." };
    case "REJECTED":
      return { title: "Ditolak outlet", body: o.cancelReason ?? "Outlet tidak bisa memproses pesanan ini." };
    case "NOT_PICKED_UP":
      return { title: "Tidak diambil", body: "Pesanan tidak diambil sampai batas waktu." };
    case "DELIVERY_FAILED":
      return { title: "Gagal antar", body: o.failReason ?? "Kurir tidak berhasil mengantar pesanan." };
  }
}

export function OrderTracker({ initial, token }: { initial: PublicOrder; token: string | null }) {
  const qc = useQueryClient();
  const [cancelling, setCancelling] = useState(false);
  const url = `/api/orders/${initial.code}${token ? `?t=${encodeURIComponent(token)}` : ""}`;
  const q = useQuery({
    queryKey: ["order", initial.code],
    queryFn: () => api<PublicOrder>(url),
    initialData: initial,
    refetchInterval: (query) => (query.state.data?.isTerminal ? false : POLL_MS),
    refetchIntervalInBackground: false,
  });
  const o = q.data;
  const h = headline(o);
  const failed = ["CANCELLED", "REJECTED", "NOT_PICKED_UP", "DELIVERY_FAILED"].includes(o.status);
  const reached = new Map(o.events.map((e) => [e.status, e.at]));
  const currentIdx = o.timeline.indexOf(o.status);
  const waText = `Halo Sarifa, saya mau tanya pesanan ${o.code}.`;
  const refundNote =
    o.paymentMethod === "ONLINE" && ["REFUND_REQUIRED", "PARTIALLY_REFUNDED", "REFUNDED"].includes(o.paymentStatus)
      ? o.paymentStatus === "REFUNDED"
        ? "Dana sudah dikembalikan ke metode pembayaran asal."
        : o.paymentStatus === "PARTIALLY_REFUNDED"
          ? `Sebagian dana (${o.refundedAmount.toLocaleString("id-ID")}) sudah dikembalikan.`
          : "Dana akan dikembalikan ke metode pembayaran asal. Tim Sarifa akan menghubungimu."
      : null;

  const cancel = async () => {
    setCancelling(true);
    try {
      await api(`/api/orders/${o.code}/cancel`, { method: "POST", json: { token } });
      toast.success("Pesanan dibatalkan.");
      await qc.invalidateQueries({ queryKey: ["order", o.code] });
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "Gagal membatalkan.");
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="pt-6 pb-12">
      <article aria-labelledby="status-judul" className="overflow-hidden rounded-2xl border border-border bg-card">
        <header className={cn("px-5 pt-5 pb-4", failed && "bg-cabai-soft/60")}>
          <p className="text-xs font-semibold text-muted-foreground">Kode pesanan</p>
          <p className="ticket-code mt-0.5 font-mono text-lg font-bold">{o.code}</p>
          <h1 id="status-judul" className="mt-4 font-display text-3xl leading-tight font-semibold" aria-live="polite">
            {h.title}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{h.body}</p>
          {o.estimateAt ? (
            <p className="mt-3 text-sm">
              {o.type === "PICKUP" ? "Perkiraan siap" : "Perkiraan tiba"} sekitar <span className="tabular font-semibold">{formatTime(o.estimateAt)} WIB</span>
            </p>
          ) : null}
          {o.scheduledAt ? (
            <p className="mt-1 text-sm">
              Jadwal ambil: <span className="font-semibold">{formatDateTime(o.scheduledAt)} WIB</span>
            </p>
          ) : null}
          {refundNote ? <Notice className="mt-3">{refundNote}</Notice> : null}
          {o.payUrl ? (
            <Button asChild size="lg" className="mt-4 w-full">
              <a href={o.payUrl}>
                Bayar sekarang · <Price amount={o.total} />
              </a>
            </Button>
          ) : null}
        </header>
        <div className="perforation" />

        <section aria-label="Riwayat status" className="px-5 py-5">
          <ol className="relative space-y-4">
            {o.timeline.map((s, i) => {
              const done = reached.has(s) && (!failed || i <= currentIdx || currentIdx === -1);
              const current = s === o.status;
              return (
                <li key={s} className="flex items-start gap-3">
                  <span
                    aria-hidden
                    className={cn("mt-1 size-3 shrink-0 rounded-full border-2", current ? "border-primary bg-primary" : done ? "border-foreground bg-foreground" : "border-input bg-card")}
                  />
                  <div className="flex flex-1 items-baseline justify-between gap-3">
                    <span className={cn("text-sm", current ? "font-semibold" : done ? "" : "text-muted-foreground")}>
                      {STATUS_LABEL[s]}
                      {current ? <span className="sr-only"> (status saat ini)</span> : null}
                    </span>
                    {reached.get(s) ? <span className="tabular text-xs text-muted-foreground">{formatTime(reached.get(s)!)}</span> : null}
                  </div>
                </li>
              );
            })}
            {failed ? (
              <li className="flex items-start gap-3">
                <span aria-hidden className="mt-1 size-3 shrink-0 rounded-full border-2 border-destructive bg-destructive" />
                <span className="text-sm font-semibold text-destructive">{STATUS_LABEL[o.status]}</span>
              </li>
            ) : null}
          </ol>
          {q.isError ? <p className="mt-4 text-xs text-muted-foreground">Status belum bisa diperbarui. Mencoba lagi otomatis...</p> : null}
        </section>
        <div className="perforation" />

        <section aria-labelledby="rincian" className="px-5 py-5">
          <h2 id="rincian" className="font-semibold">
            {o.type === "PICKUP" ? "Ambil di outlet" : "Diantar ke"}
          </h2>
          {o.type === "DELIVERY" ? (
            <p className="mt-1 text-sm text-muted-foreground">
              {o.addressDetail}
              {o.addressLandmark ? ` (${o.addressLandmark})` : ""}
            </p>
          ) : (
            <p className="mt-1 text-sm text-muted-foreground">{site.address}</p>
          )}
          <p className="mt-1 text-sm text-muted-foreground">
            Atas nama {o.contactName} · {o.contactPhone}
          </p>

          <ul className="mt-4 space-y-2 text-sm">
            {o.items.map((i) => (
              <li key={i.id} className="flex justify-between gap-3">
                <span className="min-w-0">
                  <span className="tabular font-semibold">{i.qty}×</span> {i.name}
                  {i.options.length ? <span className="block text-xs text-muted-foreground">{i.options.map((x) => x.choice).join(", ")}</span> : null}
                  {i.note ? <span className="block text-xs text-muted-foreground italic">&ldquo;{i.note}&rdquo;</span> : null}
                </span>
                <Price amount={i.lineTotal} />
              </li>
            ))}
          </ul>
          <PriceSummary className="mt-4" pricing={o} type={o.type} voucherCode={o.voucherCode} />
          <p className="mt-3 text-xs text-muted-foreground">
            {o.paymentMethod === "ONLINE"
              ? `Bayar online (${o.onlineChannel === "VA" ? "virtual account" : "QRIS / e-wallet"})`
              : o.type === "PICKUP"
                ? "Bayar di kasir saat mengambil"
                : "Bayar tunai ke kurir"}
          </p>
        </section>
      </article>

      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        {site.whatsappCs ? (
          <Button asChild variant="outline" size="lg">
            <a href={whatsappLink(site.whatsappCs, waText)} target="_blank" rel="noopener">
              Tanya CS lewat WhatsApp
            </a>
          </Button>
        ) : null}
        {o.canCancel ? (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" size="lg" disabled={cancelling}>
                Batalkan pesanan
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Batalkan pesanan {o.code}?</AlertDialogTitle>
                <AlertDialogDescription>
                  {o.paymentStatus === "PAID" ? "Pembayaranmu akan dikembalikan ke metode bayar asal." : "Pesanan akan dibatalkan dan tidak diproses outlet."}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Tidak jadi</AlertDialogCancel>
                <AlertDialogAction onClick={cancel} className="bg-destructive text-white hover:bg-destructive/90">
                  Ya, batalkan
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        ) : null}
      </div>
    </div>
  );
}
