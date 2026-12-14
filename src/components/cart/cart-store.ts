"use client";

import { useSyncExternalStore } from "react";

/**
 * Cart kept on the device (localStorage) for guests, mirrored to the account for
 * signed-in customers (see CartSync). Prices here are only what the customer last saw;
 * the server re-prices everything at quote and checkout.
 */
export type CartLine = {
  key: string;
  itemId: string;
  choiceIds: string[];
  qty: number;
  note: string;
  name: string;
  optionsLabel: string;
  unitPrice: number;
  imageUrl: string | null;
};

const STORAGE_KEY = "sarifa_cart_v1";
type Listener = () => void;

let lines: CartLine[] = [];
let loaded = false;
const listeners = new Set<Listener>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as CartLine[]) : [];
    lines = Array.isArray(parsed) ? parsed.filter((l) => l && typeof l.itemId === "string" && l.qty > 0) : [];
  } catch {
    lines = [];
  }
  window.addEventListener("storage", (e) => {
    if (e.key === STORAGE_KEY) {
      loaded = false;
      load();
      emit();
    }
  });
}

function emit() {
  for (const l of listeners) l();
}

function commit(next: CartLine[]) {
  lines = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
  } catch {
    // storage full or blocked: the cart still works for this tab
  }
  emit();
}

export const lineKey = (itemId: string, choiceIds: string[], note: string) => `${itemId}|${[...choiceIds].sort().join(",")}|${note.trim()}`;

export const cart = {
  get: () => {
    load();
    return lines;
  },
  subscribe(listener: Listener) {
    load();
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  add(line: Omit<CartLine, "key">) {
    const key = lineKey(line.itemId, line.choiceIds, line.note);
    const existing = lines.find((l) => l.key === key);
    if (existing) commit(lines.map((l) => (l.key === key ? { ...l, qty: Math.min(50, l.qty + line.qty), unitPrice: line.unitPrice } : l)));
    else commit([...lines, { ...line, key }]);
  },
  setQty(key: string, qty: number) {
    if (qty <= 0) return cart.remove(key);
    commit(lines.map((l) => (l.key === key ? { ...l, qty: Math.min(50, qty) } : l)));
  },
  remove(key: string) {
    commit(lines.filter((l) => l.key !== key));
  },
  replace(next: CartLine[]) {
    commit(next);
  },
  clear() {
    commit([]);
  },
};

const EMPTY: CartLine[] = [];

export function useCart() {
  return useSyncExternalStore(cart.subscribe, cart.get, () => EMPTY);
}

export function cartCount(ls: CartLine[]) {
  return ls.reduce((s, l) => s + l.qty, 0);
}

export function cartSubtotal(ls: CartLine[]) {
  return ls.reduce((s, l) => s + l.qty * l.unitPrice, 0);
}

/** What the server needs: ids, choices, quantities, notes, and the price the customer saw. */
export function toServerLines(ls: CartLine[]) {
  return ls.map((l) => ({ itemId: l.itemId, choiceIds: l.choiceIds, qty: l.qty, note: l.note, seenUnitPrice: l.unitPrice }));
}
