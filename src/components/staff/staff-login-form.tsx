"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, ApiError } from "@/lib/api-client";

export function StaffLoginForm({ next }: { next: string | null }) {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <form
      className="mt-6 space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
          const r = await api<{ next: string }>("/api/auth/staff-login", { method: "POST", json: { identifier, password } });
          window.location.href = r.next.startsWith("/staf/ganti-password") || !next ? r.next : next;
        } catch (err) {
          setError(err instanceof ApiError ? err.message : "Gagal masuk.");
          setBusy(false);
        }
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="identifier">Email atau username</Label>
        <Input id="identifier" autoComplete="username" autoCapitalize="none" value={identifier} onChange={(e) => setIdentifier(e.target.value)} required />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="password">Password</Label>
        <Input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      </div>
      {error ? (
        <p role="alert" className="text-sm font-semibold text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="submit" size="lg" className="w-full" disabled={busy}>
        {busy ? "Masuk..." : "Masuk"}
      </Button>
      <p className="text-xs text-muted-foreground">Lupa password? Minta super admin mereset dari menu Pengguna.</p>
    </form>
  );
}
