import type { NextRequest } from "next/server";
import { notFound } from "@/lib/errors";
import { json, route } from "@/lib/http";
import { getSessionUser } from "@/modules/auth/session";
import { getTrackedOrder } from "@/modules/order/order.service";
import { publicOrder } from "@/modules/order/public";

export const dynamic = "force-dynamic";

export const GET = route(async (req: NextRequest, ctx: { params: Promise<{ code: string }> }) => {
  const { code } = await ctx.params;
  const order = await getTrackedOrder(code.toUpperCase(), req.nextUrl.searchParams.get("t"), await getSessionUser());
  if (!order) throw notFound("Pesanan tidak ditemukan.");
  return json(publicOrder(order), { headers: { "Cache-Control": "no-store" } });
});
