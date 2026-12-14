"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, LocateFixed } from "lucide-react";
import { toast } from "sonner";
import { cart, useCart, toServerLines } from "@/components/cart/cart-store";
import { EmptyState, Notice, Price } from "@/components/site/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError } from "@/lib/api-client";
import { formatPhone } from "@/lib/phone";
import { formatTime, wibDateKey } from "@/lib/time";
import { cn } from "@/lib/utils";
import { AppSavings } from "./app-savings";
import { OtpForm } from "./otp-form";
import { PriceSummary } from "./price-summary";
import { applyServerChanges, useQuote } from "./use-quote";

const MapPicker = dynamic(() => import("./map-picker"), { ssr: false, loading: () => <Skeleton className="h-64 w-full rounded-lg" /> });

type Options = {
  store: { open: boolean; deliveryOpen: boolean; message: string | null };
  outlet: { lat: number; lng: number; radiusKm: number; address: string; prepMinutes: number };
  slots: string[];
  customer: { name: string; phone: string | null; marketingConsent: boolean } | null;
  verifiedPhone: string | null;
  addresses: { id: string; label: string; lat: number; lng: number; detail: string; landmark: string | null }[];
  isStaff: boolean;
};

type PayChoice = "QRIS_EWALLET" | "VA" | "PAY_AT_PLACE";

function newKey() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function slotLabel(iso: string) {
  const today = wibDateKey(new Date());
  const key = wibDateKey(new Date(iso));
  return `${key === today ? "Hari ini" : "Besok"}, ${formatTime(iso)}`;
}

function Section({ n, title, children, id }: { n: number; title: string; children: React.ReactNode; id?: string }) {
  return (
    <section aria-labelledby={`${id ?? n}-judul`} className="border-t border-border py-6 first:border-t-0">
      <h2 id={`${id ?? n}-judul`} className="flex items-baseline gap-3 font-display text-xl">
        <span className="tabular text-base text-muted-foreground">{n}</span>
        {title}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function CheckoutView() {
  const router = useRouter();
  const qc = useQueryClient();
  const lines = useCart();
  const options = useQuery({ queryKey: ["checkout-options"], queryFn: () => api<Options>("/api/checkout/options") });
  const opt = options.data;

  const [type, setType] = useState<"PICKUP" | "DELIVERY">("PICKUP");
  const [when, setWhen] = useState<"now" | "later">("now");
  const [slot, setSlot] = useState<string>("");
  const [point, setPoint] = useState<{ lat: number; lng: number } | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [detail, setDetail] = useState("");
  const [landmark, setLandmark] = useState("");
  const [label, setLabel] = useState("");
  const [saveAddress, setSaveAddress] = useState(false);
  const [guestName, setGuestName] = useState("");
  const [verifiedPhone, setVerifiedPhone] = useState<string | null>(null);
  const [voucherInput, setVoucherInput] = useState("");
  const [voucherCode, setVoucherCode] = useState<string | null>(null);
  const [pay, setPay] = useState<PayChoice | null>(null);
  const [notes, setNotes] = useState("");
  const [terms, setTerms] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const idem = useRef<string>("");

  useEffect(() => {
    if (!idem.current) idem.current = newKey();
  }, []);
  // Adopt server facts once the options load (adjusted during render, not in an effect).
  const [seenOpt, setSeenOpt] = useState<typeof opt>(undefined);
  if (opt !== seenOpt) {
    setSeenOpt(opt);
    if (opt?.verifiedPhone) setVerifiedPhone(opt.verifiedPhone);
    if (opt?.customer?.marketingConsent) setMarketing(true);
  }

  const paymentMethod = pay === "PAY_AT_PLACE" ? "PAY_AT_PLACE" : pay ? "ONLINE" : undefined;
  const quote = useQuote(lines, { type, address: type === "DELIVERY" ? point : null, voucherCode, paymentMethod }, !!opt);
  const q = quote.data;

  // Keep the selected payment valid when the order type or settings change.
  const available = useMemo(() => {
    const list: PayChoice[] = [];
    if (q?.payment.online.QRIS_EWALLET) list.push("QRIS_EWALLET");
    if (q?.payment.online.VA) list.push("VA");
    if (q?.payment.payAtPlace) list.push("PAY_AT_PLACE");
    return list;
  }, [q?.payment]);
  if (q && pay && !available.includes(pay)) setPay(null);

  if (lines.length === 0) {
    return (
      <div className="pt-6">
        <h1 className="font-display text-4xl font-semibold tracking-tight">Checkout</h1>
        <EmptyState className="mt-6" title="Keranjang masih kosong" body="Tambahkan menu dulu sebelum checkout.">
          <Button asChild>
            <Link href="/menu">Buka menu</Link>
          </Button>
        </EmptyState>
      </div>
    );
  }

  if (options.isPending) {
    return (
      <div className="space-y-4 pt-6" aria-busy="true" aria-label="Memuat checkout">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-28 w-full" />
      </div>
    );
  }
  if (options.isError || !opt) {
    return (
      <div className="pt-6">
        <Notice tone="error" title="Checkout belum bisa dibuka">
          {options.error?.message}{" "}
          <button type="button" className="inline-flex min-h-11 items-center font-semibold underline" onClick={() => options.refetch()}>
            Coba lagi
          </button>
        </Notice>
      </div>
    );
  }
  if (opt.isStaff) {
    return (
      <div className="pt-6">
        <Notice tone="warn" title="Kamu masuk sebagai staf">
          Akun staf tidak bisa membuat pesanan pelanggan. Keluar dari panel staf dulu untuk memesan.
        </Notice>
      </div>
    );
  }

  const phone = verifiedPhone;
  const isMember = !!opt.customer;
  const contactName = isMember ? opt.customer!.name : guestName.trim();
  const deliveryBlocked = type === "DELIVERY" && (!opt.store.deliveryOpen || (q?.delivery && !q.delivery.ok));
  const belowMin = type === "DELIVERY" && q && q.pricing.subtotal < q.minOrderDelivery;

  const problems: string[] = [];
  if (!opt.store.open) problems.push(opt.store.message ?? "Toko sedang tutup.");
  if (q && q.issues.length > 0) problems.push("Ada perubahan di keranjang.");
  if (type === "PICKUP" && when === "later" && !slot) problems.push("Pilih jadwal ambil.");
  if (type === "DELIVERY" && !point) problems.push("Pilih lokasi antar di peta.");
  if (type === "DELIVERY" && detail.trim().length < 5) problems.push("Tulis detail alamat.");
  if (deliveryBlocked) problems.push("Alamat tidak bisa diantar.");
  if (belowMin) problems.push("Belum mencapai minimum belanja delivery.");
  if (!phone) problems.push("Verifikasi nomor WhatsApp.");
  if (!isMember && contactName.length < 2) problems.push("Tulis nama pemesan.");
  if (!pay) problems.push("Pilih metode pembayaran.");
  if (!terms) problems.push("Setujui Syarat & Ketentuan.");

  const submit = async () => {
    setFormError(null);
    if (problems.length > 0 || !q || !pay) {
      setFormError(problems[0] ?? "Lengkapi data pesanan.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await api<{ code: string; trackingToken: string; payUrl: string | null }>("/api/checkout", {
        method: "POST",
        json: {
          idempotencyKey: idem.current,
          lines: toServerLines(lines),
          type,
          scheduledAt: type === "PICKUP" && when === "later" ? slot : null,
          address: type === "DELIVERY" && point ? { ...point, detail: detail.trim(), landmark: landmark.trim(), label: label.trim(), save: isMember && saveAddress } : null,
          voucherCode,
          paymentMethod: pay === "PAY_AT_PLACE" ? "PAY_AT_PLACE" : "ONLINE",
          onlineChannel: pay === "PAY_AT_PLACE" ? null : pay,
          notes: notes.trim(),
          guestName: isMember ? undefined : contactName,
          expectedTotal: q.pricing.total,
          acceptTerms: true,
          marketingConsent: marketing,
        },
      });
      cart.clear();
      if (res.payUrl) {
        window.location.href = res.payUrl;
      } else {
        router.push(`/pesanan/${res.code}?t=${res.trackingToken}`);
      }
    } catch (e) {
      const err = e instanceof ApiError ? e : null;
      setFormError(err?.message ?? "Pesanan gagal dibuat. Coba lagi.");
      if (err && ["TOTAL_CHANGED", "CART_CHANGED"].includes(err.code)) {
        await qc.invalidateQueries({ queryKey: ["quote"] });
      }
      if (err && err.code.startsWith("VOUCHER_")) setVoucherCode(null);
      setSubmitting(false);
    }
  };

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      toast.error("Browser ini tidak mendukung lokasi. Ketuk peta untuk memilih.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPoint({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setSavedId(null);
        setLocating(false);
      },
      () => {
        toast.error("Lokasi tidak bisa dibaca. Izinkan akses lokasi atau ketuk peta.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };

  const payLabel: Record<PayChoice, { title: string; body: string }> = {
    QRIS_EWALLET: { title: "QRIS / e-wallet", body: "GoPay, ShopeePay, atau scan QRIS dari aplikasi bank & e-wallet lain." },
    VA: { title: "Virtual account bank", body: "BCA, BNI, BRI, Mandiri, Permata, CIMB. Batas bayar lebih lama." },
    PAY_AT_PLACE: type === "PICKUP" ? { title: "Bayar di kasir", body: "Tunai atau QRIS saat mengambil pesanan." } : { title: "Bayar tunai ke kurir", body: "Siapkan uang pas saat pesanan tiba." },
  };

  return (
    <div className="pt-6 pb-40">
      <h1 className="font-display text-4xl font-semibold tracking-tight">Checkout</h1>
      {!opt.store.open ? (
        <Notice tone="warn" className="mt-4">
          {opt.store.message}
        </Notice>
      ) : null}
      {q && q.issues.length > 0 ? (
        <Notice tone="warn" title="Ada perubahan di keranjangmu" className="mt-4">
          <ul className="list-disc pl-4">
            {q.issues.map((i) => (
              <li key={`${i.index}-${i.kind}`}>{i.message}</li>
            ))}
          </ul>
          <Button size="sm" variant="ink" className="mt-3" onClick={() => cart.replace(applyServerChanges(lines, q))}>
            Terima perubahan
          </Button>
        </Notice>
      ) : null}

      <Section n={1} title="Cara pesan">
        <div role="radiogroup" aria-label="Jenis pesanan" className="grid grid-cols-2 gap-2">
          {(["PICKUP", "DELIVERY"] as const).map((t) => {
            const disabled = t === "DELIVERY" && !opt.store.deliveryOpen;
            const selected = type === t;
            return (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={disabled}
                onClick={() => setType(t)}
                className={cn(
                  "rounded-lg border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                  selected ? "border-foreground bg-card ring-1 ring-foreground" : "border-input bg-card hover:bg-muted",
                )}
              >
                <span className="block font-semibold">{t === "PICKUP" ? "Ambil sendiri" : "Diantar"}</span>
                <span className="block text-xs text-muted-foreground">{t === "PICKUP" ? "Di outlet Jl. Pelita" : disabled ? "Sedang tutup" : `Sampai ${opt.outlet.radiusKm} km`}</span>
              </button>
            );
          })}
        </div>

        {type === "PICKUP" ? (
          <fieldset className="mt-5">
            <legend className="text-sm font-semibold">Kapan diambil?</legend>
            <div className="mt-2 space-y-2">
              <label className="flex min-h-11 items-center gap-3">
                <input type="radio" name="when" className="size-5 accent-[var(--primary)]" checked={when === "now"} onChange={() => setWhen("now")} />
                <span className="text-sm">Secepatnya (siap sekitar {opt.outlet.prepMinutes} menit setelah diterima)</span>
              </label>
              <label className="flex min-h-11 items-center gap-3">
                <input type="radio" name="when" className="size-5 accent-[var(--primary)]" checked={when === "later"} onChange={() => setWhen("later")} disabled={opt.slots.length === 0} />
                <span className="text-sm">Jadwalkan</span>
              </label>
            </div>
            {when === "later" ? (
              <div className="mt-2">
                <Label htmlFor="slot" className="sr-only">
                  Jadwal ambil
                </Label>
                <select id="slot" value={slot} onChange={(e) => setSlot(e.target.value)} className="h-11 w-full rounded-lg border border-input bg-card px-3 text-base">
                  <option value="">Pilih jam ambil</option>
                  {opt.slots.map((s) => (
                    <option key={s} value={s}>
                      {slotLabel(s)}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </fieldset>
        ) : (
          <div className="mt-5 space-y-4">
            {opt.addresses.length > 0 ? (
              <fieldset>
                <legend className="text-sm font-semibold">Alamat tersimpan</legend>
                <div className="mt-2 space-y-2">
                  {opt.addresses.map((a) => (
                    <label key={a.id} className={cn("flex items-start gap-3 rounded-lg border p-3", savedId === a.id ? "border-foreground" : "border-input")}>
                      <input
                        type="radio"
                        name="saved"
                        className="mt-0.5 size-5 accent-[var(--primary)]"
                        checked={savedId === a.id}
                        onChange={() => {
                          setSavedId(a.id);
                          setPoint({ lat: a.lat, lng: a.lng });
                          setDetail(a.detail);
                          setLandmark(a.landmark ?? "");
                          setLabel(a.label);
                        }}
                      />
                      <span className="text-sm">
                        <span className="block font-semibold">{a.label}</span>
                        <span className="text-muted-foreground">{a.detail}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
            ) : null}
            <div>
              <div className="flex items-end justify-between gap-2">
                <p className="text-sm font-semibold">Titik antar</p>
                <Button type="button" variant="outline" size="sm" onClick={useMyLocation} disabled={locating}>
                  <LocateFixed aria-hidden /> {locating ? "Mencari..." : "Lokasi saya"}
                </Button>
              </div>
              <p className="mt-1 mb-2 text-xs text-muted-foreground">Ketuk peta atau geser pin ke rumahmu. Kotak hitam adalah outlet Sarifa.</p>
              <MapPicker
                outlet={{ lat: opt.outlet.lat, lng: opt.outlet.lng }}
                radiusKm={opt.outlet.radiusKm}
                value={point}
                onChange={(p) => {
                  setPoint(p);
                  setSavedId(null);
                }}
              />
              {q?.delivery ? (
                q.delivery.ok ? (
                  <p className="mt-2 text-sm text-daun">
                    <Check aria-hidden className="mr-1 inline size-4" />
                    {q.delivery.distanceKm.toLocaleString("id-ID")} km dari outlet, bisa diantar.
                  </p>
                ) : (
                  <Notice tone="error" className="mt-2">
                    {q.delivery.message}
                  </Notice>
                )
              ) : null}
              {belowMin && q ? (
                <Notice tone="warn" className="mt-2">
                  Minimum belanja delivery <Price amount={q.minOrderDelivery} />.
                </Notice>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="detail">Detail alamat</Label>
              <Textarea
                id="detail"
                rows={2}
                maxLength={300}
                value={detail}
                onChange={(e) => setDetail(e.target.value)}
                placeholder="Nama jalan, nomor rumah, blok, RT/RW"
                autoComplete="street-address"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="landmark">
                Patokan <span className="font-normal text-muted-foreground">(opsional)</span>
              </Label>
              <Input id="landmark" maxLength={150} value={landmark} onChange={(e) => setLandmark(e.target.value)} placeholder="Contoh: pagar hijau, depan masjid" />
            </div>
            {isMember && !savedId ? (
              <div className="space-y-2">
                <label className="flex min-h-11 items-center gap-3 text-sm">
                  <input type="checkbox" className="size-5 accent-[var(--primary)]" checked={saveAddress} onChange={(e) => setSaveAddress(e.target.checked)} />
                  Simpan alamat ini
                </label>
                {saveAddress ? (
                  <div className="space-y-1.5">
                    <Label htmlFor="addr-label">Nama alamat</Label>
                    <Input id="addr-label" maxLength={40} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Rumah, Kantor, Kos" />
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        )}
      </Section>

      <Section n={2} title="Data pemesan">
        {isMember ? (
          <p className="text-sm">
            <span className="font-semibold">{opt.customer!.name}</span> · {formatPhone(opt.customer!.phone)}
          </p>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="guest-name">Nama</Label>
              <Input id="guest-name" autoComplete="name" maxLength={60} value={guestName} onChange={(e) => setGuestName(e.target.value)} placeholder="Nama untuk dipanggil di kasir" />
            </div>
            {phone ? (
              <p className="flex items-center gap-2 text-sm">
                <Check aria-hidden className="size-4 text-daun" /> Nomor {formatPhone(phone)} terverifikasi.
                <button type="button" className="inline-flex min-h-11 items-center font-semibold underline" onClick={() => setVerifiedPhone(null)}>
                  Ganti
                </button>
              </p>
            ) : (
              <OtpForm purpose="guest" onVerified={(p) => setVerifiedPhone(p)} />
            )}
            <p className="text-xs text-muted-foreground">
              Status pesanan dikirim ke WhatsApp ini.{" "}
              <Link href="/masuk?next=/checkout" className="inline-flex min-h-11 items-center font-semibold text-foreground underline">
                Masuk ke akun
              </Link>{" "}
              untuk menyimpan alamat dan riwayat.
            </p>
          </div>
        )}
      </Section>

      <Section n={3} title="Voucher">
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setVoucherCode(voucherInput.trim() ? voucherInput.trim().toUpperCase() : null);
          }}
        >
          <Label htmlFor="voucher" className="sr-only">
            Kode voucher
          </Label>
          <Input id="voucher" value={voucherInput} onChange={(e) => setVoucherInput(e.target.value)} placeholder="Kode voucher" autoCapitalize="characters" maxLength={40} className="uppercase" />
          <Button type="submit" variant="outline" className="shrink-0" disabled={!voucherInput.trim()}>
            Pakai
          </Button>
        </form>
        {q?.voucher ? (
          q.voucher.ok ? (
            <p className="mt-2 flex items-center justify-between text-sm text-daun" role="status">
              <span>
                <Check aria-hidden className="mr-1 inline size-4" />
                {q.voucher.code} dipakai, hemat <Price amount={q.voucher.discount} />
              </span>
              <button
                type="button"
                className="inline-flex min-h-11 items-center font-semibold text-foreground underline"
                onClick={() => {
                  setVoucherCode(null);
                  setVoucherInput("");
                }}
              >
                Lepas
              </button>
            </p>
          ) : (
            <p className="mt-2 text-sm font-semibold text-destructive" role="alert">
              {q.voucher.message}
            </p>
          )
        ) : null}
        {q ? <AppSavings amount={q.appSavings} /> : null}
      </Section>

      <Section n={4} title="Pembayaran">
        {q?.payment.onlineNotice ? (
          <Notice tone="warn" className="mb-3">
            {q.payment.onlineNotice}
          </Notice>
        ) : null}
        {available.length === 0 && q ? <Notice tone="error">Belum ada metode pembayaran yang aktif untuk jenis pesanan ini.</Notice> : null}
        <div role="radiogroup" aria-label="Metode pembayaran" className="space-y-2">
          {available.map((p) => (
            <label key={p} className={cn("flex items-start gap-3 rounded-lg border bg-card p-3", pay === p ? "border-foreground ring-1 ring-foreground" : "border-input")}>
              <input type="radio" name="pay" className="mt-0.5 size-5 accent-[var(--primary)]" checked={pay === p} onChange={() => setPay(p)} />
              <span className="text-sm">
                <span className="block font-semibold">{payLabel[p].title}</span>
                <span className="text-muted-foreground">{payLabel[p].body}</span>
              </span>
            </label>
          ))}
        </div>
      </Section>

      <Section n={5} title="Catatan & rincian">
        <Label htmlFor="notes">
          Catatan untuk outlet <span className="font-normal text-muted-foreground">(opsional)</span>
        </Label>
        <Textarea id="notes" className="mt-1.5" rows={2} maxLength={200} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Contoh: tolong bungkus terpisah" />

        <div className="mt-6 rounded-xl border border-border bg-card">
          <ul className="space-y-2 p-4 text-sm">
            {lines.map((l) => (
              <li key={l.key} className="flex justify-between gap-3">
                <span className="min-w-0">
                  <span className="tabular font-semibold">{l.qty}×</span> {l.name}
                  {l.optionsLabel ? <span className="block text-xs text-muted-foreground">{l.optionsLabel}</span> : null}
                </span>
                <Price amount={l.qty * l.unitPrice} />
              </li>
            ))}
          </ul>
          <div className="perforation" />
          <div className="p-4">{q ? <PriceSummary pricing={q.pricing} type={type} voucherCode={q.voucher?.ok ? q.voucher.code : null} /> : <Skeleton className="h-24 w-full" />}</div>
        </div>

        <div className="mt-6 space-y-1">
          <label className="flex items-start gap-3 py-2 text-sm">
            <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-[var(--primary)]" checked={terms} onChange={(e) => setTerms(e.target.checked)} required />
            <span>
              Saya setuju dengan{" "}
              <Link href="/syarat-ketentuan" target="_blank" className="font-semibold underline">
                Syarat & Ketentuan
              </Link>{" "}
              dan{" "}
              <Link href="/kebijakan-privasi" target="_blank" className="font-semibold underline">
                Kebijakan Privasi
              </Link>{" "}
              Sarifa. <span className="text-muted-foreground">(wajib)</span>
            </span>
          </label>
          <label className="flex items-start gap-3 py-2 text-sm">
            <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-[var(--primary)]" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} />
            <span>
              Kirimi saya info promo Sarifa lewat WhatsApp. <span className="text-muted-foreground">(opsional, bisa dimatikan kapan saja)</span>
            </span>
          </label>
        </div>
      </Section>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-3xl">
          {formError ? (
            <p className="mb-2 text-sm font-semibold text-destructive" role="alert">
              {formError}
            </p>
          ) : null}
          <div className="flex items-center gap-3">
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Total bayar</p>
              {q ? <Price amount={q.pricing.total} className="font-display text-xl font-semibold" /> : <Skeleton className="h-6 w-24" />}
            </div>
            <Button size="lg" className="flex-1" onClick={submit} disabled={submitting || quote.isFetching || !q}>
              {submitting ? "Memproses..." : pay === "PAY_AT_PLACE" ? "Pesan sekarang" : "Lanjut bayar"}
            </Button>
          </div>
          {problems.length > 0 && !formError ? <p className="mt-1.5 text-xs text-muted-foreground">Belum lengkap: {problems[0]}</p> : null}
        </div>
      </div>
    </div>
  );
}
