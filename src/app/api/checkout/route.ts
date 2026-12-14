import type { NextRequest } from "next/server";
import { clientIp, json, parseBody, route } from "@/lib/http";
import { enforce } from "@/lib/rate-limit";
import { getSessionUser, getVerifiedGuestPhone } from "@/modules/auth/session";
import { createOrder } from "@/modules/order/order.service";
import { checkoutSchema } from "@/modules/order/schemas";

export const POST = route(async (req: NextRequest) => {
  const input = await parseBody(req, checkoutSchema);
  await enforce(`checkout:ip:${clientIp(req)}`, 20, 600, "Terlalu banyak pesanan dari jaringan ini. Coba lagi beberapa menit lagi.");
  const user = await getSessionUser();
  const result = await createOrder(input, { user, guestPhone: await getVerifiedGuestPhone(), userAgent: req.headers.get("user-agent") });
  return json(result, { status: 201 });
});
