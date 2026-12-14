import { z } from "zod";
import { cartSchema } from "@/modules/cart/schemas";

export const addressInputSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  detail: z.string().trim().min(5, "Tulis detail alamat (jalan, nomor rumah)").max(300),
  landmark: z.string().trim().max(150).optional().default(""),
  label: z.string().trim().max(40).optional().default(""),
  save: z.boolean().optional().default(false),
});

export const quoteSchema = z.object({
  lines: cartSchema,
  type: z.enum(["PICKUP", "DELIVERY"]).default("PICKUP"),
  address: addressInputSchema.pick({ lat: true, lng: true }).nullish(),
  voucherCode: z.string().trim().max(40).nullish(),
  paymentMethod: z.enum(["ONLINE", "PAY_AT_PLACE"]).optional(),
});

export const checkoutSchema = z
  .object({
    idempotencyKey: z.string().min(16).max(80),
    lines: cartSchema.min(1, "Keranjang masih kosong"),
    type: z.enum(["PICKUP", "DELIVERY"]),
    scheduledAt: z.string().datetime().nullish(),
    address: addressInputSchema.nullish(),
    voucherCode: z.string().trim().max(40).nullish(),
    paymentMethod: z.enum(["ONLINE", "PAY_AT_PLACE"]),
    onlineChannel: z.enum(["QRIS_EWALLET", "VA"]).nullish(),
    notes: z.string().trim().max(200).optional().default(""),
    guestName: z.string().trim().max(60).optional(),
    expectedTotal: z.number().int().nonnegative(),
    acceptTerms: z.literal(true, { message: "Setujui Syarat & Ketentuan dan Kebijakan Privasi untuk melanjutkan" }),
    marketingConsent: z.boolean().optional().default(false),
  })
  .superRefine((v, ctx) => {
    if (v.type === "DELIVERY" && !v.address) ctx.addIssue({ code: "custom", path: ["address"], message: "Pilih lokasi antar di peta" });
    if (v.paymentMethod === "ONLINE" && !v.onlineChannel) ctx.addIssue({ code: "custom", path: ["onlineChannel"], message: "Pilih metode pembayaran online" });
  });

export type CheckoutInput = z.infer<typeof checkoutSchema>;
export type QuoteInput = z.infer<typeof quoteSchema>;

export const REJECT_REASONS = ["Stok habis", "Outlet sedang terlalu ramai", "Alamat di luar jangkauan", "Pesanan tidak wajar", "Lainnya"] as const;
export const FAIL_REASONS = ["Pelanggan tidak bisa dihubungi", "Alamat tidak ditemukan", "Pelanggan menolak pesanan", "Kendala di jalan", "Lainnya"] as const;
