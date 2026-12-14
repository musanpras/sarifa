import type { NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { AppError, notFound } from "@/lib/errors";
import { json, parseBody, route } from "@/lib/http";
import { assertOutletScope, requirePermission } from "@/modules/auth/guards";
import { assignCourier, confirmCounterPayment, transition } from "@/modules/order/order.service";
import { REJECT_REASONS } from "@/modules/order/schemas";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("accept") }),
  z.object({ action: z.literal("reject"), reason: z.enum(REJECT_REASONS), detail: z.string().trim().max(200).optional() }),
  z.object({ action: z.literal("prepare") }),
  z.object({ action: z.literal("ready") }),
  z.object({ action: z.literal("assign"), courierId: z.string().min(1) }),
  z.object({ action: z.literal("complete") }),
  z.object({ action: z.literal("confirm_payment") }),
  z.object({ action: z.literal("not_picked_up") }),
]);

export const POST = route(async (req: NextRequest, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requirePermission("order.process");
  const { id } = await ctx.params;
  const input = await parseBody(req, schema);
  const order = await db.order.findUnique({ where: { id }, select: { outletId: true } });
  if (!order) throw notFound("Pesanan tidak ditemukan.");
  assertOutletScope(user, order.outletId);
  const who = { actor: user.role, userId: user.id };

  switch (input.action) {
    case "accept":
      await transition(id, "ACCEPTED", who);
      break;
    case "reject": {
      if (input.reason === "Lainnya" && !input.detail) throw new AppError("Tulis alasan penolakan.", 422);
      const reason = input.reason === "Lainnya" ? input.detail! : input.detail ? `${input.reason}: ${input.detail}` : input.reason;
      await transition(id, "REJECTED", who, { note: reason, data: { cancelReason: reason } });
      break;
    }
    case "prepare":
      await transition(id, "PREPARING", who);
      break;
    case "ready":
      await transition(id, "READY_FOR_PICKUP", who);
      break;
    case "assign":
      await requirePermission("order.assignCourier");
      await assignCourier(id, input.courierId, user);
      break;
    case "complete":
      await transition(id, "COMPLETED", who);
      break;
    case "confirm_payment":
      await confirmCounterPayment(id, user);
      break;
    case "not_picked_up":
      await transition(id, "NOT_PICKED_UP", who, { note: "Ditandai tidak diambil oleh staf", data: { cancelReason: "Tidak diambil" } });
      break;
  }
  return json({ ok: true });
});
