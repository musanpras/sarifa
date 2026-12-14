"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, ApiError } from "@/lib/api-client";
import { formatPhone } from "@/lib/phone";

type Props = {
  purpose: "login" | "guest";
  /** extra field sent with verification (new account name) */
  name?: string;
  onVerified: (phone: string, info: { isNew?: boolean }) => void;
  submitLabel?: string;
};

/** Phone number, then a 6-digit WhatsApp code. Used for login and guest checkout. */
export function OtpForm({ purpose, name, onVerified, submitLabel = "Verifikasi" }: Props) {
  const [phone, setPhone] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ phone: string }>("/api/auth/otp/request", { method: "POST", json: { phone } });
      setSentTo(r.phone);
      setCode("");
      setCooldown(60);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Gagal mengirim kode.");
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    if (!sentTo) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ isNew?: boolean }>("/api/auth/otp/verify", { method: "POST", json: { phone: sentTo, code, purpose, name } });
      onVerified(sentTo, r);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Verifikasi gagal.");
    } finally {
      setBusy(false);
    }
  };

  if (!sentTo) {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
        className="space-y-2"
      >
        <Label htmlFor={`phone-${purpose}`}>Nomor WhatsApp</Label>
        <div className="flex gap-2">
          <Input
            id={`phone-${purpose}`}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="0812 3456 7890"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            aria-invalid={!!error}
            aria-describedby={`phone-${purpose}-help`}
            required
          />
          <Button type="submit" variant="ink" disabled={busy || phone.replace(/\D/g, "").length < 9} className="shrink-0">
            {busy ? "Mengirim..." : "Kirim kode"}
          </Button>
        </div>
        <p id={`phone-${purpose}-help`} className={error ? "text-sm font-semibold text-destructive" : "text-xs text-muted-foreground"} role={error ? "alert" : undefined}>
          {error ?? "Kode 6 angka dikirim lewat WhatsApp."}
        </p>
      </form>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void verify();
      }}
      className="space-y-2"
    >
      <Label htmlFor={`otp-${purpose}`}>Kode dari WhatsApp ke {formatPhone(sentTo)}</Label>
      <div className="flex gap-2">
        <Input
          id={`otp-${purpose}`}
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          placeholder="6 angka"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          className="tabular tracking-[0.3em]"
          aria-invalid={!!error}
          autoFocus
          required
        />
        <Button type="submit" disabled={busy || code.length !== 6} className="shrink-0">
          {busy ? "Memeriksa..." : submitLabel}
        </Button>
      </div>
      {error ? (
        <p className="text-sm font-semibold text-destructive" role="alert">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-x-4 text-sm">
        <button type="button" className="inline-flex min-h-11 items-center font-semibold text-primary disabled:text-muted-foreground" onClick={() => void send()} disabled={busy || cooldown > 0}>
          {cooldown > 0 ? `Kirim ulang (${cooldown})` : "Kirim ulang kode"}
        </button>
        <button type="button" className="inline-flex min-h-11 items-center font-semibold" onClick={() => setSentTo(null)}>
          Ganti nomor
        </button>
      </div>
    </form>
  );
}
