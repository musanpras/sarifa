import { z } from "zod";

export const cartLineSchema = z.object({
  itemId: z.string().min(1).max(40),
  choiceIds: z.array(z.string().min(1).max(40)).max(30).default([]),
  qty: z.number().int().min(1, "Jumlah minimal 1").max(50, "Jumlah maksimal 50 per menu"),
  note: z.string().trim().max(140, "Catatan maksimal 140 karakter").optional().default(""),
  /** price the customer last saw, to detect changes */
  seenUnitPrice: z.number().int().nonnegative().optional(),
});

export type CartLineInput = z.infer<typeof cartLineSchema>;

export const cartSchema = z.array(cartLineSchema).max(40, "Keranjang terlalu banyak item");
