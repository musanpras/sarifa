import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6">
      <p className="font-display text-2xl text-primary">Sarifa</p>
      <h1 className="mt-6 font-display text-4xl font-semibold">Halaman tidak ditemukan</h1>
      <p className="mt-2 text-muted-foreground">Tautan ini mungkin salah ketik, atau pesanan ini tidak bisa dibuka tanpa tautan lengkap dari WhatsApp.</p>
      <div className="mt-6 flex gap-2">
        <Button asChild>
          <Link href="/menu">Buka menu</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/">Beranda</Link>
        </Button>
      </div>
    </main>
  );
}
