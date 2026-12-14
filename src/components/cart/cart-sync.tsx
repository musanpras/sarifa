"use client";

import { useEffect, useRef } from "react";
import { cart, type CartLine } from "./cart-store";

/** For signed-in customers: merge the device cart with the account cart, then keep the account copy updated. */
export function CartSync({ signedIn }: { signedIn: boolean }) {
  const ready = useRef(false);

  useEffect(() => {
    if (!signedIn) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/cart");
        if (!res.ok) return;
        const data = (await res.json()) as { lines: CartLine[] };
        if (cancelled) return;
        const local = cart.get();
        const merged = [...local];
        for (const l of data.lines) if (!merged.some((m) => m.key === l.key)) merged.push(l);
        cart.replace(merged);
      } finally {
        ready.current = true;
      }
    })();

    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsub = cart.subscribe(() => {
      if (!ready.current) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        void fetch("/api/cart", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lines: cart.get() }) });
      }, 800);
    });
    return () => {
      cancelled = true;
      clearTimeout(timer);
      unsub();
    };
  }, [signedIn]);

  return null;
}
