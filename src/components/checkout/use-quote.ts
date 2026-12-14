"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api-client";
import { toServerLines, type CartLine } from "@/components/cart/cart-store";

export type QuoteResponse = {
  lines: { index: number; itemId: string; name: string; unitPrice: number; qty: number; lineTotal: number; options: { choice: string }[]; note: string }[];
  issues: { index: number; itemId: string; name: string; kind: "REMOVED" | "UNAVAILABLE" | "OPTIONS_INVALID" | "PRICE_CHANGED"; message: string; oldPrice?: number; newPrice?: number }[];
  pricing: { subtotal: number; discount: number; tax: number; serviceFee: number; deliveryFee: number; deliverySubsidy: number; total: number };
  store: { open: boolean; deliveryOpen: boolean; message: string | null };
  delivery: { ok: true; distanceKm: number; fee: number } | { ok: false; distanceKm: number; message: string } | null;
  minOrderDelivery: number;
  payment: { payAtPlace: boolean; online: { QRIS_EWALLET: boolean; VA: boolean }; onlineNotice: string | null };
  voucher: { code: string; ok: boolean; message: string | null; discount: number } | null;
  appSavings: number;
};

export type QuoteArgs = {
  type: "PICKUP" | "DELIVERY";
  address?: { lat: number; lng: number } | null;
  voucherCode?: string | null;
  paymentMethod?: "ONLINE" | "PAY_AT_PLACE";
};

export function useQuote(lines: CartLine[], args: QuoteArgs, enabled = true) {
  const serverLines = toServerLines(lines);
  return useQuery({
    queryKey: ["quote", serverLines, args],
    queryFn: () => api<QuoteResponse>("/api/cart/quote", { method: "POST", json: { lines: serverLines, ...args } }),
    enabled: enabled && lines.length > 0,
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
}

/** Apply the server's view of the cart: drop unavailable lines, take new prices. */
export function applyServerChanges(lines: CartLine[], q: QuoteResponse): CartLine[] {
  const drop = new Set(q.issues.filter((i) => i.kind !== "PRICE_CHANGED").map((i) => i.index));
  return lines
    .map((l, index) => {
      if (drop.has(index)) return null;
      const priced = q.lines.find((p) => p.index === index);
      return priced ? { ...l, unitPrice: priced.unitPrice } : l;
    })
    .filter((l): l is CartLine => l !== null);
}
