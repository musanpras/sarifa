import "server-only";
import { getItemsForPricing } from "@/modules/catalog/catalog.service";
import type { PricingLine } from "@/modules/pricing/calculate-pricing";
import { validateOptions, type SelectedOption } from "./options";
import type { CartLineInput } from "./schemas";

export type PricedLine = PricingLine & {
  index: number;
  name: string;
  imageUrl: string | null;
  basePrice: number;
  options: SelectedOption[];
  choiceIds: string[];
  lineTotal: number;
  note: string;
};

export type CartIssue = {
  index: number;
  itemId: string;
  name: string;
  kind: "REMOVED" | "UNAVAILABLE" | "OPTIONS_INVALID" | "PRICE_CHANGED";
  message: string;
  oldPrice?: number;
  newPrice?: number;
};

/**
 * Re-price the cart from the database (FR-08). The client never supplies prices;
 * `seenUnitPrice` only lets us tell the customer that a price changed.
 */
export async function repriceCart(outletId: string, input: CartLineInput[]): Promise<{ lines: PricedLine[]; issues: CartIssue[] }> {
  const items = await getItemsForPricing(outletId, [...new Set(input.map((l) => l.itemId))]);
  const byId = new Map(items.map((i) => [i.id, i]));
  const lines: PricedLine[] = [];
  const issues: CartIssue[] = [];

  input.forEach((l, index) => {
    const item = byId.get(l.itemId);
    if (!item || !item.isActive) {
      issues.push({ index, itemId: l.itemId, name: "Menu", kind: "REMOVED", message: "Menu ini sudah tidak dijual dan dikeluarkan dari keranjang." });
      return;
    }
    if (!item.isAvailable) {
      issues.push({ index, itemId: item.id, name: item.name, kind: "UNAVAILABLE", message: `${item.name} sedang habis dan dikeluarkan dari keranjang.` });
      return;
    }
    const v = validateOptions(item.optionGroups, l.choiceIds);
    if (!v.ok) {
      issues.push({ index, itemId: item.id, name: item.name, kind: "OPTIONS_INVALID", message: `${item.name}: ${v.message}` });
      return;
    }
    const unitPrice = item.priceOnline + v.extra;
    if (l.seenUnitPrice != null && l.seenUnitPrice !== unitPrice) {
      issues.push({
        index,
        itemId: item.id,
        name: item.name,
        kind: "PRICE_CHANGED",
        message: `Harga ${item.name} berubah.`,
        oldPrice: l.seenUnitPrice,
        newPrice: unitPrice,
      });
    }
    lines.push({
      index,
      itemId: item.id,
      categoryId: item.categoryId,
      name: item.name,
      imageUrl: item.imageUrl,
      basePrice: item.priceOnline,
      options: v.selected,
      choiceIds: v.selected.map((o) => o.choiceId),
      unitPrice,
      qty: l.qty,
      lineTotal: unitPrice * l.qty,
      note: l.note ?? "",
    });
  });

  return { lines, issues };
}
