import type { NextRequest } from "next/server";
import { z } from "zod";
import { json, parseBody, route } from "@/lib/http";
import { getSessionUser } from "@/modules/auth/session";
import { customerCancel } from "@/modules/order/order.service";

export const POST = route(async (req: NextRequest, ctx: { params: Promise<{ code: string }> }) => {
  const { code } = await ctx.params;
  const { token } = await parseBody(req, z.object({ token: z.string().max(64).nullish() }));
  await customerCancel(code.toUpperCase(), token ?? null, await getSessionUser());
  return json({ ok: true });
});
