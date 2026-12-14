import type { Metadata } from "next";
import Link from "next/link";
import { DraftBanner, Prose } from "@/components/site/legal";
import { Button } from "@/components/ui/button";
import { site } from "@/lib/site";

export const metadata: Metadata = { title: "Tentang Sarifa", description: "Sarifa, makanan & minuman di Jl. Pelita, Pekanbaru. Buka 24 jam.", alternates: { canonical: "/tentang" } };

export default function AboutPage() {
  return (
    <article className="max-w-2xl pt-6 pb-12">
      <h1 className="font-display text-4xl font-semibold tracking-tight">Tentang Sarifa</h1>
      <DraftBanner />
      <Prose>
        <p>
          Sarifa adalah tempat makan dan minum di {site.address}. Kami buka 24 jam dan melayani pesanan langsung di outlet, ambil sendiri (pickup), dan antar ke rumah di Kota Pekanbaru oleh kurir
          Sarifa sendiri.
        </p>
        <p>Lewat website ini kamu bisa melihat menu dengan harga online, memesan lebih dulu tanpa antre di kasir, dan melacak status pesanan sampai selesai.</p>
        <p className="text-sm text-muted-foreground">[Cerita singkat Sarifa dari pemilik: sejak kapan berdiri, menu andalan, dan siapa di baliknya.]</p>
      </Prose>
      <Button asChild className="mt-8">
        <Link href="/menu">Lihat menu</Link>
      </Button>
    </article>
  );
}
