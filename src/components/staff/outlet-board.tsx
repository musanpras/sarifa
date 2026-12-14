"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, BellOff, MapPin, Phone, Printer } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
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
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError } from "@/lib/api-client";
import { formatPhone } from "@/lib/phone";
import { whatsappLink } from "@/lib/site";
import { formatTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { StaffOrder } from "@/modules/order/staff-view";
import { REJECT_REASONS } from "@/modules/order/schemas";

const POLL_MS = 3000;
const BEEP_EVERY_MS = 2500;

type Queue = {
  now: string;
  outlet: { id: string; name: string; isOpen: boolean; isDeliveryOpen: boolean; state: { open: boolean; deliveryOpen: boolean; message: string | null } };
  active: StaffOrder[];
  recent: StaffOrder[];
  couriers: { id: string; name: string }[];
};

type Action =
  | { action: "accept" | "prepare" | "ready" | "complete" | "confirm_payment" | "not_picked_up" }
  | { action: "reject"; reason: (typeof REJECT_REASONS)[number]; detail?: string }
  | { action: "assign"; courierId: string };

const COLUMNS = [
  { key: "new", label: "Baru", statuses: ["PLACED"] },
  { key: "doing", label: "Diproses", statuses: ["ACCEPTED", "PREPARING"] },
  { key: "out", label: "Siap & antar", statuses: ["READY_FOR_PICKUP", "COURIER_ASSIGNED", "OUT_FOR_DELIVERY"] },
] as const;
type ColumnKey = (typeof COLUMNS)[number]["key"];

// ---------------------------------------------------------------------------
// Clock synced to the server, so countdowns do not drift with a wrong tablet clock
// ---------------------------------------------------------------------------
function useServerNow(serverNow: string | undefined) {
  const offset = useRef(0);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (serverNow) offset.current = new Date(serverNow).getTime() - Date.now();
  }, [serverNow]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() + offset.current), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

// ---------------------------------------------------------------------------
// Repeating alarm while new orders wait. Browsers only allow audio after a tap,
// so the board asks for one ("Aktifkan suara").
// ---------------------------------------------------------------------------
function useAlarm(ringing: boolean) {
  const ctx = useRef<AudioContext | null>(null);
  const wakeLock = useRef<{ release: () => Promise<void> } | null>(null);
  const [enabled, setEnabled] = useState(false);

  const beep = useCallback(() => {
    const ac = ctx.current;
    if (!ac) return;
    const t0 = ac.currentTime;
    [880, 660, 880].forEach((freq, i) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "square";
      osc.frequency.value = freq;
      const start = t0 + i * 0.18;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.25, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.15);
      osc.connect(gain).connect(ac.destination);
      osc.start(start);
      osc.stop(start + 0.16);
    });
  }, []);

  const requestWakeLock = useCallback(async () => {
    try {
      const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
      if (nav.wakeLock && document.visibilityState === "visible") wakeLock.current = await nav.wakeLock.request("screen");
    } catch {
      // Not supported or denied: the board still works, the screen may just dim.
    }
  }, []);

  const enable = useCallback(async () => {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) {
      toast.error("Browser ini tidak mendukung suara notifikasi.");
      return;
    }
    ctx.current ??= new AC();
    await ctx.current.resume();
    setEnabled(true);
    beep();
    void requestWakeLock();
  }, [beep, requestWakeLock]);

  const disable = useCallback(() => {
    setEnabled(false);
    void wakeLock.current?.release().catch(() => {});
    wakeLock.current = null;
  }, []);

  useEffect(() => {
    if (!enabled || !ringing) return;
    beep();
    const t = setInterval(beep, BEEP_EVERY_MS);
    return () => clearInterval(t);
  }, [enabled, ringing, beep]);

  useEffect(() => {
    if (!enabled) return;
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void ctx.current?.resume();
        void requestWakeLock();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [enabled, requestWakeLock]);

  return { enabled, enable, disable };
}

// ---------------------------------------------------------------------------

export function OutletBoard({ canAssign }: { canAssign: boolean }) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["outlet-queue"],
    queryFn: () => api<Queue>("/api/outlet/queue"),
    refetchInterval: POLL_MS,
    refetchIntervalInBackground: true,
    retry: 1,
  });
  const data = q.data;
  const now = useServerNow(data?.now);
  const [tab, setTab] = useState<ColumnKey>("new");
  const [rejecting, setRejecting] = useState<StaffOrder | null>(null);

  const newCount = data?.active.filter((o) => o.status === "PLACED").length ?? 0;
  const alarm = useAlarm(newCount > 0);

  useEffect(() => {
    document.title = newCount > 0 ? `(${newCount}) Pesanan baru · Sarifa` : "Panel outlet · Sarifa";
  }, [newCount]);

  const act = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Action }) => api<{ ok: true }>(`/api/outlet/orders/${id}`, { method: "POST", json: body }),
    onSuccess: (_, { body }) => {
      // On phones only one column is visible, so say where the order went.
      const moved: Partial<Record<Action["action"], string>> = {
        accept: "Diterima, pindah ke Diproses.",
        ready: "Siap diambil, pindah ke Siap & antar.",
        assign: "Kurir ditugaskan, pindah ke Siap & antar.",
      };
      const msg = moved[body.action];
      if (msg) toast.success(msg);
      return qc.invalidateQueries({ queryKey: ["outlet-queue"] });
    },
    onError: (e) => {
      toast.error(e instanceof ApiError ? e.message : "Gagal memproses. Coba lagi.");
      void qc.invalidateQueries({ queryKey: ["outlet-queue"] });
    },
  });
  const run = (o: StaffOrder, body: Action) => act.mutate({ id: o.id, body });
  const busyId = act.isPending ? act.variables?.id : null;

  const columns = useMemo(() => COLUMNS.map((c) => ({ ...c, orders: (data?.active ?? []).filter((o) => (c.statuses as readonly string[]).includes(o.status)) })), [data]);

  if (q.isPending) {
    return <p className="py-20 text-center text-sm text-muted-foreground">Memuat antrean…</p>;
  }
  if (!data) {
    return (
      <Notice tone="error" title="Antrean tidak bisa dimuat" className="mt-6">
        {q.error instanceof ApiError ? q.error.message : "Periksa koneksi internet."}{" "}
        <button type="button" className="font-semibold underline underline-offset-2" onClick={() => q.refetch()}>
          Coba lagi
        </button>
      </Notice>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <StoreToggles outlet={data.outlet} />
        <div className="ml-auto flex items-center gap-2">
          {alarm.enabled ? (
            <Button variant="outline" onClick={alarm.disable}>
              <Bell className="text-daun" /> Suara aktif
            </Button>
          ) : (
            <Button variant={newCount > 0 ? "default" : "ink"} onClick={alarm.enable}>
              <BellOff /> Aktifkan suara
            </Button>
          )}
        </div>
      </div>

      {q.isError ? (
        <Notice tone="error" className="mt-3">
          Koneksi terputus. Data terakhir pukul {formatTime(data.now)}, mencoba lagi otomatis.
        </Notice>
      ) : null}
      {!alarm.enabled ? (
        <Notice tone="warn" className="mt-3">
          Ketuk <b>Aktifkan suara</b> sekali setiap membuka panel, agar pesanan baru berbunyi.
        </Notice>
      ) : null}

      {/* Tabs on phones, three columns on tablets and up */}
      <div role="tablist" aria-label="Status pesanan" className="mt-4 grid grid-cols-3 gap-1 rounded-xl bg-paper-deep p-1 lg:hidden">
        {columns.map((c) => (
          <button
            key={c.key}
            role="tab"
            type="button"
            aria-selected={tab === c.key}
            onClick={() => setTab(c.key)}
            className={cn("flex h-11 items-center justify-center gap-1.5 rounded-lg text-sm font-semibold", tab === c.key ? "bg-card shadow-sm" : "text-muted-foreground")}
          >
            {c.label}
            <span className={cn("tabular min-w-5 rounded-full px-1.5 text-xs", c.key === "new" && c.orders.length > 0 ? "bg-primary text-primary-foreground" : "bg-muted")}>{c.orders.length}</span>
          </button>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        {columns.map((c) => (
          <section key={c.key} aria-label={c.label} className={cn("min-w-0", tab !== c.key && "hidden lg:block")}>
            <h2 className="mb-2 hidden items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground lg:flex">
              {c.label}
              <span className={cn("tabular rounded-full px-2 py-0.5 text-xs", c.key === "new" && c.orders.length > 0 ? "bg-primary text-primary-foreground" : "bg-paper-deep text-foreground")}>
                {c.orders.length}
              </span>
            </h2>
            <div className="space-y-3">
              {c.orders.length === 0 ? (
                <p className="rounded-xl border border-dashed border-input px-4 py-8 text-center text-sm text-muted-foreground">
                  {c.key === "new" ? "Belum ada pesanan baru." : c.key === "doing" ? "Tidak ada yang sedang diproses." : "Kosong."}
                </p>
              ) : (
                c.orders.map((o) => (
                  <OrderCard key={o.id} order={o} now={now} busy={busyId === o.id} couriers={data.couriers} canAssign={canAssign} onAction={(body) => run(o, body)} onReject={() => setRejecting(o)} />
                ))
              )}
            </div>
          </section>
        ))}
      </div>

      <RecentList orders={data.recent} />

      <RejectDialog
        key={rejecting?.id ?? "closed"}
        order={rejecting}
        pending={act.isPending}
        onClose={() => setRejecting(null)}
        onSubmit={(reason, detail) => {
          if (!rejecting) return;
          act.mutate({ id: rejecting.id, body: { action: "reject", reason, detail } }, { onSuccess: () => setRejecting(null) });
        }}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------

function StoreToggles({ outlet }: { outlet: Queue["outlet"] }) {
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: (body: { isOpen?: boolean; isDeliveryOpen?: boolean }) => api("/api/outlet/store", { method: "POST", json: body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["outlet-queue"] }),
    onError: (e) => toast.error(e instanceof ApiError ? e.message : "Gagal menyimpan."),
  });
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Toggle label="Toko" on={outlet.isOpen} onLabel="Buka" offLabel="Tutup" disabled={m.isPending} onChange={(v) => m.mutate({ isOpen: v })} />
      <Toggle label="Delivery" on={outlet.isDeliveryOpen} onLabel="Buka" offLabel="Tutup" disabled={m.isPending || !outlet.isOpen} onChange={(v) => m.mutate({ isDeliveryOpen: v })} />
      {outlet.state.message ? <span className="text-sm text-muted-foreground">{outlet.state.message}</span> : null}
    </div>
  );
}

function Toggle({ label, on, onLabel, offLabel, disabled, onChange }: { label: string; on: boolean; onLabel: string; offLabel: string; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <div role="group" aria-label={label} className="flex items-center gap-1 rounded-xl border border-border bg-card p-1">
      <span className="px-2 text-sm font-semibold">{label}</span>
      {[true, false].map((v) => (
        <button
          key={String(v)}
          type="button"
          aria-pressed={on === v}
          disabled={disabled}
          onClick={() => on !== v && onChange(v)}
          className={cn(
            "h-10 min-w-16 rounded-lg px-3 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50",
            on === v ? (v ? "bg-daun text-white" : "bg-foreground text-background") : "text-muted-foreground hover:bg-muted",
          )}
        >
          {v ? onLabel : offLabel}
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------

function minutesAgo(iso: string | null, now: number) {
  if (!iso) return "";
  const m = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));
  return m < 1 ? "baru saja" : `${m} mnt lalu`;
}

function countdown(iso: string, now: number) {
  const s = Math.floor((new Date(iso).getTime() - now) / 1000);
  if (s <= 0) return null;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function PaymentTag({ o }: { o: StaffOrder }) {
  let text: string;
  let tone: "ok" | "warn" | "bad" | "plain" = "plain";
  if (o.paymentStatus === "REFUND_REQUIRED") {
    text = "Perlu refund";
    tone = "bad";
  } else if (o.paymentStatus === "PAID") {
    text = o.paymentMethod === "ONLINE" ? "Lunas online" : o.type === "DELIVERY" ? "Tunai diterima" : "Lunas di kasir";
    tone = "ok";
  } else if (o.paymentMethod === "PAY_AT_PLACE") {
    text = o.type === "DELIVERY" ? "Tunai ke kurir" : "Bayar di kasir";
    tone = "warn";
  } else {
    text = "Menunggu bayar";
    tone = "warn";
  }
  const tones = { ok: "bg-daun-soft text-daun", warn: "bg-kunyit-soft text-[#6b4708]", bad: "bg-cabai-soft text-destructive", plain: "bg-muted" };
  return <span className={cn("inline-flex h-6 items-center rounded-md px-2 text-xs font-semibold", tones[tone])}>{text}</span>;
}

function OrderCard({
  order: o,
  now,
  busy,
  couriers,
  canAssign,
  onAction,
  onReject,
}: {
  order: StaffOrder;
  now: number;
  busy: boolean;
  couriers: Queue["couriers"];
  canAssign: boolean;
  onAction: (a: Action) => void;
  onReject: () => void;
}) {
  const isNew = o.status === "PLACED";
  const left = isNew && o.acceptDueAt ? countdown(o.acceptDueAt, now) : null;
  const urgent = left !== null && new Date(o.acceptDueAt!).getTime() - now < 60_000;
  const payAtCounter = o.type === "PICKUP" && o.paymentMethod === "PAY_AT_PLACE" && o.paymentStatus !== "PAID";

  return (
    <article className={cn("overflow-hidden rounded-xl border bg-card", isNew ? "border-primary/50 shadow-[0_0_0_3px_color-mix(in_oklch,var(--primary),transparent_88%)]" : "border-border")}>
      <header className="flex items-start gap-3 px-4 pt-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="ticket-code text-lg">{o.code.slice(-4)}</span>
            <span className={cn("inline-flex h-6 items-center rounded-md px-2 text-xs font-bold uppercase tracking-wide", o.type === "DELIVERY" ? "bg-foreground text-background" : "bg-paper-deep")}>
              {o.type === "DELIVERY" ? "Antar" : "Ambil"}
            </span>
            <PaymentTag o={o} />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {o.code} · masuk {o.placedAt ? formatTime(o.placedAt) : "-"} ({minutesAgo(o.placedAt, now)}) · {o.statusLabel}
          </p>
        </div>
        <Button asChild variant="ghost" size="icon-sm" aria-label={`Cetak ${o.code}`}>
          <a href={`/outlet/cetak/${o.id}`} target="_blank" rel="noopener">
            <Printer />
          </a>
        </Button>
      </header>

      {o.scheduledAt ? <p className="mx-4 mt-2 rounded-md bg-kunyit-soft px-3 py-1.5 text-sm font-semibold text-[#6b4708]">Dijadwalkan pukul {formatTime(o.scheduledAt)} WIB</p> : null}

      <ul className="mt-2 divide-y divide-border/70 px-4">
        {o.items.map((i) => (
          <li key={i.id} className="flex gap-3 py-2">
            <span className="tabular w-7 shrink-0 text-base font-bold">{i.qty}×</span>
            <div className="min-w-0">
              <p className="font-semibold leading-snug">{i.name}</p>
              {i.options.length > 0 ? <p className="text-sm text-muted-foreground">{i.options.map((op) => op.choice).join(" · ")}</p> : null}
              {i.note ? <p className="mt-0.5 text-sm font-medium text-primary">Catatan: {i.note}</p> : null}
            </div>
          </li>
        ))}
      </ul>
      {o.notes ? <p className="mx-4 mt-1 rounded-md bg-kunyit-soft px-3 py-2 text-sm">Catatan pesanan: {o.notes}</p> : null}

      <div className="mt-2 space-y-1 border-t border-border/70 px-4 py-2 text-sm">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate font-semibold">{o.contactName}</span>
          <Price amount={o.total} className="font-bold" />
        </div>
        {o.canContact && o.contactPhone ? (
          <div className="flex flex-wrap gap-x-4">
            <a href={`tel:+${o.contactPhone}`} className="inline-flex min-h-11 items-center gap-1.5 font-medium text-primary underline-offset-2 hover:underline">
              <Phone className="size-4" /> {formatPhone(o.contactPhone)}
            </a>
            <a
              href={whatsappLink(o.contactPhone, `Halo ${o.contactName}, dari Sarifa soal pesanan ${o.code}.`)}
              target="_blank"
              rel="noopener"
              className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-2 hover:underline"
            >
              WhatsApp
            </a>
          </div>
        ) : null}
        {o.type === "DELIVERY" && o.addressDetail ? (
          <p className="flex gap-1.5 text-muted-foreground">
            <MapPin className="mt-0.5 size-4 shrink-0" />
            <span>
              {o.addressDetail}
              {o.addressLandmark ? ` (patokan: ${o.addressLandmark})` : ""}
              {o.distanceKm != null ? ` · ${o.distanceKm.toFixed(1)} km` : ""}
            </span>
          </p>
        ) : null}
        {o.courier ? (
          <p className="text-muted-foreground">
            Kurir: <span className="font-semibold text-foreground">{o.courier.name}</span>
          </p>
        ) : null}
      </div>

      <footer className="space-y-2 border-t border-border bg-paper-deep/40 px-4 py-3">
        {isNew ? (
          <>
            <p className={cn("text-sm", urgent ? "font-semibold text-destructive" : "text-muted-foreground")} aria-live="polite">
              {left ? (
                <>
                  Terima dalam <span className="tabular">{left}</span>, atau batal otomatis.
                </>
              ) : (
                "Lewat batas terima. Pesanan akan dibatalkan sistem."
              )}
            </p>
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <Button size="lg" disabled={busy} onClick={() => onAction({ action: "accept" })}>
                Terima pesanan
              </Button>
              <Button size="lg" variant="destructive" disabled={busy} onClick={onReject}>
                Tolak
              </Button>
            </div>
          </>
        ) : null}

        {o.status === "ACCEPTED" ? (
          <Button size="lg" className="w-full" disabled={busy} onClick={() => onAction({ action: "prepare" })}>
            Mulai siapkan
          </Button>
        ) : null}

        {o.status === "PREPARING" && o.type === "PICKUP" ? (
          <Button size="lg" className="w-full" disabled={busy} onClick={() => onAction({ action: "ready" })}>
            Siap diambil
          </Button>
        ) : null}

        {(o.status === "PREPARING" || o.status === "COURIER_ASSIGNED") && o.type === "DELIVERY" && canAssign ? (
          <AssignCourier order={o} couriers={couriers} busy={busy} onAssign={(courierId) => onAction({ action: "assign", courierId })} />
        ) : null}

        {o.status === "OUT_FOR_DELIVERY" ? <p className="text-sm text-muted-foreground">Kurir sedang di jalan. Kurir yang menandai selesai.</p> : null}

        {payAtCounter && o.status !== "PLACED" ? (
          <Button size="lg" variant={o.status === "READY_FOR_PICKUP" ? "default" : "outline"} className="w-full" disabled={busy} onClick={() => onAction({ action: "confirm_payment" })}>
            Sudah bayar di kasir · <Price amount={o.total} />
          </Button>
        ) : null}

        {o.status === "READY_FOR_PICKUP" ? (
          <>
            <Button size="lg" variant={payAtCounter ? "outline" : "default"} className="w-full" disabled={busy || payAtCounter} onClick={() => onAction({ action: "complete" })}>
              Sudah diambil, selesai
            </Button>
            {payAtCounter ? <p className="text-xs text-muted-foreground">Konfirmasi pembayaran dulu sebelum menandai selesai.</p> : null}
            {o.pickupDueAt ? <p className="text-xs text-muted-foreground">Batas ambil {formatTime(o.pickupDueAt)} WIB.</p> : null}
            <NotPickedUp code={o.code} busy={busy} onConfirm={() => onAction({ action: "not_picked_up" })} />
          </>
        ) : null}
      </footer>
    </article>
  );
}

function AssignCourier({ order, couriers, busy, onAssign }: { order: StaffOrder; couriers: Queue["couriers"]; busy: boolean; onAssign: (id: string) => void }) {
  const [courierId, setCourierId] = useState(order.courier?.id ?? "");
  if (couriers.length === 0) {
    return <Notice tone="warn">Belum ada akun kurir aktif. Admin bisa menambahkannya di menu Pengguna.</Notice>;
  }
  const reassign = order.status === "COURIER_ASSIGNED";
  const id = `courier-${order.id}`;
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-semibold">
        {reassign ? "Ganti kurir" : "Tugaskan kurir"}
      </label>
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <select
          id={id}
          value={courierId}
          onChange={(e) => setCourierId(e.target.value)}
          className="h-12 w-full rounded-lg border border-input bg-card px-3 text-base outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
        >
          <option value="">Pilih kurir</option>
          {couriers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <Button size="lg" variant={reassign ? "outline" : "default"} disabled={busy || !courierId || courierId === order.courier?.id} onClick={() => onAssign(courierId)}>
          {reassign ? "Ganti" : "Tugaskan"}
        </Button>
      </div>
    </div>
  );
}

function NotPickedUp({ code, busy, onConfirm }: { code: string; busy: boolean; onConfirm: () => void }) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="ghost" className="w-full text-muted-foreground" disabled={busy}>
          Tandai tidak diambil
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Tandai {code} tidak diambil?</AlertDialogTitle>
          <AlertDialogDescription>Pesanan ditutup. Jika sudah dibayar online, pesanan masuk daftar perlu refund untuk admin.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Batal</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>Ya, tidak diambil</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function RejectDialog({
  order,
  pending,
  onClose,
  onSubmit,
}: {
  order: StaffOrder | null;
  pending: boolean;
  onClose: () => void;
  onSubmit: (reason: (typeof REJECT_REASONS)[number], detail?: string) => void;
}) {
  const [reason, setReason] = useState<(typeof REJECT_REASONS)[number] | null>(null);
  const [detail, setDetail] = useState("");
  const needsDetail = reason === "Lainnya";
  return (
    <Dialog open={!!order} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Tolak pesanan {order?.code}</DialogTitle>
          <DialogDescription>Pelanggan menerima alasan ini lewat WhatsApp. Pembayaran online yang sudah masuk ditandai perlu refund.</DialogDescription>
        </DialogHeader>
        <div role="radiogroup" aria-label="Alasan penolakan" className="grid gap-2">
          {REJECT_REASONS.map((r) => (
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
          <Button variant="default" disabled={pending || !reason || (needsDetail && !detail.trim())} onClick={() => reason && onSubmit(reason, detail.trim() || undefined)}>
            Tolak pesanan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RecentList({ orders }: { orders: StaffOrder[] }) {
  if (orders.length === 0) return null;
  return (
    <details className="mt-8 rounded-xl border border-border bg-card">
      <summary className="flex min-h-12 cursor-pointer items-center px-4 text-sm font-semibold">Selesai dan batal, 3 jam terakhir ({orders.length})</summary>
      <ul className="divide-y divide-border border-t border-border">
        {orders.map((o) => (
          <li key={o.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
            <span className="ticket-code">{o.code.slice(-4)}</span>
            <span className="min-w-0 flex-1 truncate">
              {o.contactName} · {o.type === "DELIVERY" ? "Antar" : "Ambil"}
            </span>
            <span className={cn("font-medium", o.status === "COMPLETED" ? "text-daun" : "text-muted-foreground")}>{o.statusLabel}</span>
            <Price amount={o.total} className="w-24 text-right" />
          </li>
        ))}
      </ul>
    </details>
  );
}
