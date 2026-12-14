import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/account/login-form";
import { getSessionUser } from "@/modules/auth/session";

export const metadata: Metadata = { title: "Masuk", robots: { index: false } };

function safeNext(next?: string) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/akun";
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const user = await getSessionUser();
  if (user?.role === "CUSTOMER") redirect(safeNext(next));
  return (
    <div className="mx-auto max-w-md pt-10">
      <h1 className="font-display text-4xl font-semibold tracking-tight">Masuk ke Sarifa</h1>
      <p className="mt-2 text-sm text-muted-foreground">Pakai nomor WhatsApp. Belum punya akun? Akun dibuat otomatis setelah kode terverifikasi.</p>
      <LoginForm next={safeNext(next)} />
    </div>
  );
}
