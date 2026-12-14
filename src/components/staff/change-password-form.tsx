"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, ApiError } from "@/lib/api-client";

export function ChangePasswordForm() {
  const [v, setV] = useState({ current: "", next: "", confirm: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.value });

  return (
    <form
      className="mt-6 space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
          const r = await api<{ next: string }>("/api/auth/change-password", { method: "POST", json: v });
          window.location.href = r.next;
        } catch (err) {
          setError(err instanceof ApiError ? err.message : "Gagal mengganti password.");
          setBusy(false);
        }
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="current">Password saat ini</Label>
        <Input id="current" type="password" autoComplete="current-password" value={v.current} onChange={set("current")} required />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="next">Password baru</Label>
        <Input id="next" type="password" autoComplete="new-password" value={v.next} onChange={set("next")} required minLength={10} aria-describedby="pw-help" />
        <p id="pw-help" className="text-xs text-muted-foreground">
          Minimal 10 karakter, gabungan huruf dan angka.
        </p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="confirm">Ulangi password baru</Label>
        <Input id="confirm" type="password" autoComplete="new-password" value={v.confirm} onChange={set("confirm")} required />
      </div>
      {error ? (
        <p role="alert" className="text-sm font-semibold text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="submit" size="lg" className="w-full" disabled={busy}>
        {busy ? "Menyimpan..." : "Simpan password"}
      </Button>
    </form>
  );
}
