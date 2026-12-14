"use client";

import Link from "next/link";
import { useState } from "react";
import { OtpForm } from "@/components/checkout/otp-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function LoginForm({ next }: { next: string }) {
  const [name, setName] = useState("");
  return (
    <div className="mt-8 space-y-5">
      <div className="space-y-1.5">
        <Label htmlFor="login-name">
          Nama <span className="font-normal text-muted-foreground">(untuk akun baru)</span>
        </Label>
        <Input id="login-name" autoComplete="name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="Nama panggilan" />
      </div>
      <OtpForm
        purpose="login"
        name={name.trim() || undefined}
        submitLabel="Masuk"
        onVerified={() => {
          // Full reload so the header and cart sync pick up the new session.
          window.location.href = next;
        }}
      />
      <p className="text-xs text-muted-foreground">
        Dengan masuk, kamu menyetujui{" "}
        <Link href="/syarat-ketentuan" className="inline-flex min-h-11 items-center font-semibold text-foreground underline">
          Syarat & Ketentuan
        </Link>{" "}
        dan{" "}
        <Link href="/kebijakan-privasi" className="inline-flex min-h-11 items-center font-semibold text-foreground underline">
          Kebijakan Privasi
        </Link>
        . Info promo hanya dikirim jika kamu mengaktifkannya sendiri di halaman akun.
      </p>
    </div>
  );
}
