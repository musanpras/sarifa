"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MapPin, Navigation, Phone } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState, Notice, Price } from "@/components/site/bits";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError } from "@/lib/api-client";
import { formatPhone } from "@/lib/phone";
import { whatsappLink } from "@/lib/site";
import { formatTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { StaffOrder } from "@/modules/order/staff-view";
import { FAIL_REASONS } from "@/modules/order/schemas";

const POLL_MS = 5000;

type Data = {
  courier: { name: string };
  active: StaffOrder[];
  done: StaffOrder[];
  cash: { date: string; orders: number; amount: number; settledAmount: number | null; settledAt: string | null };
};

type Action = { action: "depart" | "cash" | "delivered" } | { action: "failed"; reason: (typeof FAIL_REASONS)[number]; detail?: string };

export function CourierBoard() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["courier"], queryFn: () => api<Data>("/api/courier/orders"), refetchInterval: POLL_MS, retry: 1 });
  const [failing, setFailing] = useState<StaffOrder | null>(null);
  const act = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Action }) => api(`/api/courier/orders/${id}`, { method: "POST", json: body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["courier"] }),
    onError: (e) => {
      toast.error(e instanceof ApiError ? e.message : "Gagal menyimpan. Coba lagi.");
      void qc.invalidateQueries({ queryKey: ["courier"] });
    },
  });
  const busyId = act.isPending ? act.variables?.id : null;

  if (q.isPending) return <p className="py-20 text-center text-sm text-muted-foreground">Memuat tugas…</p>;
  if (!q.data) {
    return (
      <Notice tone="error" title="Tugas tidak bisa dimuat" className="mt-6">
        {q.error instanceof ApiError ? q.error.message : "Periksa koneksi internet."}{" "}
        <button type="button" className="font-semibold underline underline-offset-2" onClick={() => q.refetch()}>
          Coba lagi
        </button>
      </Notice>
    );
  }
  const d = q.data;

  return (
    <div className="mx-auto max-w-xl">
      {q.isError ? (
        <Notice tone="error" className="mb-3">
          Koneksi terputus. Mencoba lagi otomatis.
        </Notice>
      ) : null}

      <section aria-label="Rekap tunai hari ini" className="perforation rounded-xl border border-border bg-card px-4 py-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Tunai hari ini</p>
        <div className="mt-1 flex items-end justify-between gap-3">
          <Price amount={d.cash.amount} className="font-display text-3xl" />
          <span className="pb-1 text-sm text-muted-foreground">{d.cash.orders} pesanan</span>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {d.cash.settledAt ? (
            <>
              Sudah disetor <Price amount={d.cash.settledAmount ?? 0} /> pukul {formatTime(d.cash.settledAt)}.
            </>
          ) : (
            "Setor ke admin outlet di akhir shift."
          )}
        </p>
      </section>

      <h1 className="mt-6 font-display text-2xl">Tugas antar</h1>
      {d.active.length === 0 ? (
        <EmptyState className="mt-3" title="Belum ada tugas" body="Pesanan yang ditugaskan outlet muncul di sini otomatis." />
      ) : (
        <div className="mt-3 space-y-4">
          {d.active.map((o) => (
            <DeliveryCard key={o.id} order={o} busy={busyId === o.id} onAction={(body) => act.mutate({ id: o.id, body })} onFail={() => setFailing(o)} />
          ))}
        </div>
      )}

      {d.done.length > 0 ? (
        <section className="mt-8">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Selesai hari ini</h2>
          <ul className="mt-2 divide-y divide-border rounded-xl border border-border bg-card">
            {d.done.map((o) => (
              <li key={o.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <span className="ticket-code">{o.code.slice(-4)}</span>
                <span className="min-w-0 flex-1 truncate">{o.contactName}</span>
                <span className={cn("font-medium", o.status === "COMPLETED" ? "text-daun" : "text-destructive")}>{o.statusLabel}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <FailDialog
        key={failing?.id ?? "closed"}
        order={failing}
        pending={act.isPending}
        onClose={() => setFailing(null)}
        onSubmit={(reason, detail) => failing && act.mutate({ id: failing.id, body: { action: "failed", reason, detail } }, { onSuccess: () => setFailing(null) })}
      />
    </div>
  );
}

function DeliveryCard({ order: o, busy, onAction, onFail }: { order: StaffOrder; busy: boolean; onAction: (a: Action) => void; onFail: () => void }) {
  const cod = o.paymentMethod === "PAY_AT_PLACE";
  const needCash = cod && !o.cashReceivedAt;
  const maps = o.addressLat != null && o.addressLng != null ? `https://www.google.com/maps/dir/?api=1&destination=${o.addressLat},${o.addressLng}` : null;

  return (
    <article className="overflow-hidden rounded-xl border border-border bg-card">
      <header className="flex items-center gap-2 px-4 pt-3">
        <span className="ticket-code text-lg">{o.code.slice(-4)}</span>
        <span className="text-sm text-muted-foreground">{o.code}</span>
        <span className={cn("ml-auto inline-flex h-6 items-center rounded-md px-2 text-xs font-semibold", o.status === "OUT_FOR_DELIVERY" ? "bg-foreground text-background" : "bg-paper-deep")}>
          {o.statusLabel}
        </span>
      </header>

      <div className="space-y-2 px-4 py-3">
        <p className="text-lg font-semibold">{o.contactName}</p>
        {o.contactPhone ? (
          <div className="grid grid-cols-2 gap-2">
            <Button asChild variant="outline">
              <a href={`tel:+${o.contactPhone}`}>
                <Phone /> Telepon
              </a>
            </Button>
            <Button asChild variant="outline">
              <a href={whatsappLink(o.contactPhone, `Halo ${o.contactName}, saya kurir Sarifa untuk pesanan ${o.code}.`)} target="_blank" rel="noopener">
                WhatsApp
              </a>
            </Button>
          </div>
        ) : null}
        {o.contactPhone ? <p className="text-sm text-muted-foreground">{formatPhone(o.contactPhone)}</p> : null}
        <div className="flex gap-2 rounded-lg bg-paper-deep/60 px-3 py-2.5">
          <MapPin className="mt-0.5 size-4 shrink-0 text-primary" />
          <div className="text-sm">
            <p className="font-medium">{o.addressDetail ?? "Alamat tidak tersedia"}</p>
            {o.addressLandmark ? <p className="text-muted-foreground">Patokan: {o.addressLandmark}</p> : null}
            {o.distanceKm != null ? <p className="text-muted-foreground">{o.distanceKm.toFixed(1)} km dari outlet</p> : null}
          </div>
        </div>
        {maps ? (
          <Button asChild variant="ink" className="w-full">
            <a href={maps} target="_blank" rel="noopener">
              <Navigation /> Buka rute di Google Maps
            </a>
          </Button>
        ) : null}
        <details className="text-sm">
          <summary className="flex min-h-11 cursor-pointer items-center font-semibold">{o.items.reduce((n, i) => n + i.qty, 0)} item</summary>
          <ul className="pb-1 text-muted-foreground">
            {o.items.map((i) => (
              <li key={i.id}>
                {i.qty}× {i.name}
                {i.options.length ? ` (${i.options.map((op) => op.choice).join(", ")})` : ""}
              </li>
            ))}
          </ul>
        </details>
        {o.notes ? <p className="rounded-md bg-kunyit-soft px-3 py-2 text-sm">Catatan: {o.notes}</p> : null}
        <div className={cn("flex items-center justify-between rounded-lg px-3 py-2.5", needCash ? "bg-kunyit-soft" : "bg-daun-soft")}>
          <span className="text-sm font-semibold">{cod ? (o.cashReceivedAt ? "Tunai sudah diterima" : "Tagih tunai") : "Sudah dibayar online"}</span>
          {cod ? <Price amount={o.total} className="text-lg font-bold" /> : null}
        </div>
      </div>

      <footer className="space-y-2 border-t border-border bg-paper-deep/40 px-4 py-3">
        {o.status === "COURIER_ASSIGNED" ? (
          <Button size="lg" className="w-full" disabled={busy} onClick={() => onAction({ action: "depart" })}>
            Ambil pesanan dan berangkat
          </Button>
        ) : null}
        {o.status === "OUT_FOR_DELIVERY" ? (
          <>
            {needCash ? (
              <Button size="lg" className="w-full" disabled={busy} onClick={() => onAction({ action: "cash" })}>
                Tunai <Price amount={o.total} /> sudah diterima
              </Button>
            ) : null}
            <Button size="lg" variant={needCash ? "outline" : "default"} className="w-full" disabled={busy || needCash} onClick={() => onAction({ action: "delivered" })}>
              Pesanan sudah diterima pelanggan
            </Button>
            {needCash ? <p className="text-xs text-muted-foreground">Tandai tunai diterima dulu sebelum menyelesaikan.</p> : null}
            <Button variant="ghost" className="w-full text-destructive" disabled={busy} onClick={onFail}>
              Gagal antar
            </Button>
          </>
        ) : null}
      </footer>
    </article>
  );
}

function FailDialog({
  order,
  pending,
  onClose,
  onSubmit,
}: {
  order: StaffOrder | null;
  pending: boolean;
  onClose: () => void;
  onSubmit: (reason: (typeof FAIL_REASONS)[number], detail?: string) => void;
}) {
  const [reason, setReason] = useState<(typeof FAIL_REASONS)[number] | null>(null);
  const [detail, setDetail] = useState("");
  const needsDetail = reason === "Lainnya";
  return (
    <Dialog open={!!order} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Gagal antar {order?.code}</DialogTitle>
          <DialogDescription>Kembalikan pesanan ke outlet. Admin akan menghubungi pelanggan.</DialogDescription>
        </DialogHeader>
        <div role="radiogroup" aria-label="Alasan gagal antar" className="grid gap-2">
          {FAIL_REASONS.map((r) => (
            <button
              key={r}
              type="button"
              role="radio"
              aria-checked={reason === r}
              onClick={() => setReason(r)}
              className={cn("flex min-h-11 items-center rounded-lg border px-3 text-left text-sm font-medium", reason === r ? "border-primary bg-cabai-soft" : "border-input hover:bg-muted")}
            >
              {r}
            </button>
          ))}
        </div>
        <Textarea value={detail} onChange={(e) => setDetail(e.target.value)} maxLength={200} placeholder={needsDetail ? "Tulis alasannya" : "Keterangan tambahan (opsional)"} aria-label="Keterangan" />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Batal
          </Button>
          <Button disabled={pending || !reason || (needsDetail && !detail.trim())} onClick={() => reason && onSubmit(reason, detail.trim() || undefined)}>
            Simpan gagal antar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
