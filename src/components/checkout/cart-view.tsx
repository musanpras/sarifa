"use client";

import Link from "next/link";
import { Trash2 } from "lucide-react";
import { cart, cartSubtotal, useCart } from "@/components/cart/cart-store";
import { QtyStepper } from "@/components/menu/item-sheet";
import { EmptyState, Notice, Price } from "@/components/site/bits";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { AppSavings } from "./app-savings";
import { applyServerChanges, useQuote } from "./use-quote";

export function CartView() {
  const lines = useCart();
  const quote = useQuote(lines, { type: "PICKUP" });
  const q = quote.data;

  if (lines.length === 0) {
    return (
      <div className="pt-6">
        <h1 className="font-display text-4xl font-semibold tracking-tight">Keranjang</h1>
        <EmptyState className="mt-6" title="Keranjang masih kosong" body="Pilih menu dulu, nanti total dan ongkirnya muncul di sini.">
          <Button asChild>
            <Link href="/menu">Buka menu</Link>
          </Button>
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="pt-6 pb-32">
      <h1 className="font-display text-4xl font-semibold tracking-tight">Keranjang</h1>

      {q && q.issues.length > 0 ? (
        <Notice tone="warn" title="Ada perubahan di keranjangmu" className="mt-4">
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {q.issues.map((i) => (
              <li key={`${i.index}-${i.kind}`}>
                {i.message}
                {i.kind === "PRICE_CHANGED" && i.oldPrice != null && i.newPrice != null ? (
                  <>
                    {" "}
                    (<Price amount={i.oldPrice} /> menjadi <Price amount={i.newPrice} />)
                  </>
                ) : null}
              </li>
            ))}
          </ul>
          <Button size="sm" variant="ink" className="mt-3" onClick={() => cart.replace(applyServerChanges(lines, q))}>
            Perbarui keranjang
          </Button>
        </Notice>
      ) : null}

      <ul className="mt-4 divide-y divide-border border-y border-border">
        {lines.map((l) => (
          <li key={l.key} className="py-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="leading-snug font-semibold">{l.name}</p>
                {l.optionsLabel ? <p className="mt-0.5 text-sm text-muted-foreground">{l.optionsLabel}</p> : null}
                {l.note ? <p className="mt-0.5 text-sm text-muted-foreground italic">&ldquo;{l.note}&rdquo;</p> : null}
              </div>
              <Price amount={l.unitPrice * l.qty} className="font-semibold" />
            </div>
            <div className="mt-3 flex items-center justify-between">
              <QtyStepper value={l.qty} onChange={(n) => cart.setQty(l.key, n)} label={`Jumlah ${l.name}`} />
              <Button variant="ghost" size="sm" onClick={() => cart.remove(l.key)} aria-label={`Hapus ${l.name}`}>
                <Trash2 aria-hidden /> Hapus
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <Link href="/menu" className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-primary underline-offset-4 hover:underline">
        Tambah menu lain
      </Link>

      <div className="mt-6 space-y-4">
        {q ? <AppSavings amount={q.appSavings} /> : null}
        <div className="flex items-baseline justify-between">
          <span className="text-muted-foreground">Subtotal</span>
          {quote.isPending ? <Skeleton className="h-6 w-24" /> : <Price amount={q?.pricing.subtotal ?? cartSubtotal(lines)} className="font-display text-2xl font-semibold" />}
        </div>
        <p className="text-xs text-muted-foreground">Ongkir, voucher dan metode bayar dipilih di langkah berikutnya.</p>
        {quote.isError ? (
          <Notice tone="error">
            Harga belum bisa diperbarui. {quote.error.message}{" "}
            <button type="button" className="inline-flex min-h-11 items-center font-semibold underline" onClick={() => quote.refetch()}>
              Coba lagi
            </button>
          </Notice>
        ) : null}
        {q && !q.store.open ? <Notice tone="warn">{q.store.message}</Notice> : null}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-3xl">
          {q && q.issues.length === 0 && q.store.open ? (
            <Button asChild size="lg" className="w-full">
              <Link href="/checkout">Lanjut ke checkout</Link>
            </Button>
          ) : (
            <Button size="lg" className="w-full" disabled>
              {q && !q.store.open ? "Toko sedang tutup" : q && q.issues.length > 0 ? "Perbarui keranjang dulu" : "Memeriksa harga..."}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
