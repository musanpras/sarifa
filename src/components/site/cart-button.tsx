"use client";

import Link from "next/link";
import { ShoppingBag } from "lucide-react";
import { cartCount, useCart } from "@/components/cart/cart-store";

export function CartButton() {
  const lines = useCart();
  const count = cartCount(lines);
  return (
    <Link
      href="/keranjang"
      aria-label={count > 0 ? `Keranjang, ${count} item` : "Keranjang kosong"}
      className="relative inline-flex size-11 items-center justify-center rounded-lg text-foreground hover:bg-muted"
    >
      <ShoppingBag aria-hidden className="size-5" />
      {count > 0 ? (
        <span className="tabular absolute top-1 right-0.5 min-w-5 rounded-full bg-primary px-1 text-center text-[11px] leading-5 font-bold text-primary-foreground">{count > 99 ? "99+" : count}</span>
      ) : null}
    </Link>
  );
}
