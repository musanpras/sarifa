"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Plus, Search, X } from "lucide-react";
import { toast } from "sonner";
import { cart, cartCount, cartSubtotal, useCart } from "@/components/cart/cart-store";
import { EmptyState, ItemInitials, Notice, Price } from "@/components/site/bits";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { PublicMenu, PublicMenuItem } from "@/modules/catalog/catalog.service";
import { ItemSheet } from "./item-sheet";

export function CartBar() {
  const lines = useCart();
  const count = cartCount(lines);
  if (count === 0) return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <Link
        href="/keranjang"
        className="mx-auto flex h-14 max-w-xl items-center justify-between rounded-xl bg-foreground px-4 text-background shadow-[0_8px_24px_-8px_rgb(33_26_22/0.5)] hover:bg-[#3a302a]"
      >
        <span className="text-sm">
          <span className="font-semibold">{count} item</span> di keranjang
        </span>
        <span className="flex items-center gap-2 font-semibold">
          <Price amount={cartSubtotal(lines)} />
          <span aria-hidden>·</span> Lihat
        </span>
      </Link>
    </div>
  );
}

export function MenuBrowser({ menu, storeOpen, storeMessage }: { menu: PublicMenu; storeOpen: boolean; storeMessage: string | null }) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState<PublicMenuItem | null>(null);
  const [activeCat, setActiveCat] = useState<string | null>(menu[0]?.id ?? null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return menu;
    return menu.map((c) => ({ ...c, items: c.items.filter((i) => i.name.toLowerCase().includes(q) || i.description.toLowerCase().includes(q)) })).filter((c) => c.items.length > 0);
  }, [menu, query]);

  const quickAdd = (item: PublicMenuItem) => {
    if (item.optionGroups.some((g) => g.required || g.minSelect > 0)) {
      setActive(item);
      return;
    }
    cart.add({ itemId: item.id, choiceIds: [], qty: 1, note: "", name: item.name, optionsLabel: "", unitPrice: item.price, imageUrl: item.imageUrl });
    toast.success(`${item.name} masuk keranjang`);
  };

  if (menu.length === 0) {
    return <EmptyState className="mt-8" title="Menu belum tersedia" body="Outlet sedang menyiapkan daftar menu. Coba lagi nanti." />;
  }

  return (
    <div className="pb-28">
      {storeMessage ? (
        <Notice tone="warn" className="mt-4">
          {storeMessage}
        </Notice>
      ) : null}

      <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-20 -mx-4 border-b border-border bg-background px-4 pt-3 pb-2">
        <label htmlFor="cari-menu" className="sr-only">
          Cari menu
        </label>
        <div className="relative">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input id="cari-menu" type="search" inputMode="search" placeholder="Cari nasi goreng, kopi, ..." value={query} onChange={(e) => setQuery(e.target.value)} className="pl-9" />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Hapus pencarian"
              className="absolute top-0 right-0 inline-flex size-11 items-center justify-center text-muted-foreground hover:text-foreground"
            >
              <X aria-hidden className="size-4" />
            </button>
          ) : null}
        </div>
        {!query ? (
          <nav aria-label="Kategori menu" className="no-scrollbar -mx-4 mt-2 flex gap-2 overflow-x-auto px-4">
            {menu.map((c) => (
              <a
                key={c.id}
                href={`#kategori-${c.id}`}
                onClick={() => setActiveCat(c.id)}
                aria-current={activeCat === c.id ? "true" : undefined}
                className={cn(
                  "inline-flex h-11 shrink-0 items-center rounded-full border px-4 text-sm font-semibold transition-colors",
                  activeCat === c.id ? "border-foreground bg-foreground text-background" : "border-input bg-card hover:bg-muted",
                )}
              >
                {c.name}
              </a>
            ))}
          </nav>
        ) : null}
      </div>

      {filtered.length === 0 ? <EmptyState className="mt-8" title="Menu tidak ditemukan" body={`Tidak ada menu yang cocok dengan "${query}".`} /> : null}

      {filtered.map((c) => (
        <section key={c.id} aria-labelledby={`kategori-${c.id}-judul`} id={`kategori-${c.id}`} className="scroll-mt-40 pt-6">
          <h2 id={`kategori-${c.id}-judul`} className="font-display text-2xl">
            {c.name}
          </h2>
          <ul className="mt-2 divide-y divide-border">
            {c.items.map((item) => (
              <li key={item.id} className={cn("relative flex gap-4 py-4", !item.isAvailable && "opacity-60 grayscale")}>
                <button type="button" onClick={() => setActive(item)} className="min-w-0 flex-1 text-left after:absolute after:inset-0" aria-label={`${item.name}, lihat detail`}>
                  <span className="block leading-snug font-semibold">{item.name}</span>
                  {item.description ? <span className="mt-1 line-clamp-2 block text-sm text-muted-foreground">{item.description}</span> : null}
                  <span className="mt-2 flex items-center gap-2 text-sm">
                    <Price amount={item.price} className="font-semibold" />
                    {!item.isAvailable ? <span className="rounded bg-muted px-1.5 py-0.5 text-xs font-semibold text-muted-foreground">Habis</span> : null}
                  </span>
                </button>
                <div className="relative z-10 shrink-0">
                  {item.imageUrl ? (
                    <Image src={item.imageUrl} alt="" width={96} height={96} sizes="96px" className="size-24 rounded-lg object-cover" />
                  ) : (
                    <ItemInitials name={item.name} className="size-24 rounded-lg" />
                  )}
                  <button
                    type="button"
                    onClick={() => quickAdd(item)}
                    disabled={!item.isAvailable}
                    aria-label={item.isAvailable ? `Tambah ${item.name}` : `${item.name} habis`}
                    className="absolute -right-1 -bottom-2 inline-flex size-11 items-center justify-center rounded-full border border-input bg-card text-primary shadow-sm hover:bg-cabai-soft disabled:cursor-not-allowed disabled:text-muted-foreground"
                  >
                    <Plus aria-hidden className="size-5" strokeWidth={2.5} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <ItemSheet item={active} onClose={() => setActive(null)} storeOpen={storeOpen} />
      <CartBar />
    </div>
  );
}
