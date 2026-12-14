import type { NextRequest } from "next/server";
import { clientIp, json, parseBody, route } from "@/lib/http";
import { enforce } from "@/lib/rate-limit";
import { getSessionUser, getVerifiedGuestPhone } from "@/modules/auth/session";
import { quote } from "@/modules/order/order.service";
import { quoteSchema } from "@/modules/order/schemas";

/** Server-side re-pricing for the cart and checkout screens. Read-only, but rate limited (voucher probing). */
export const POST = route(async (req: NextRequest) => {
  const input = await parseBody(req, quoteSchema);
  if (input.voucherCode) await enforce(`voucher:ip:${clientIp(req)}`, 30, 600, "Terlalu banyak percobaan kode voucher. Coba lagi 10 menit lagi.");
  const user = await getSessionUser();
  const phone = user?.phone ?? (await getVerifiedGuestPhone());
  const q = await quote({ ...input, phone });
  return json(q);
});
