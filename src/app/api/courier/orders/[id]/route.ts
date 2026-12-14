import type { NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { AppError, forbidden, notFound } from "@/lib/errors";
import { json, parseBody, route } from "@/lib/http";
import { requirePermission } from "@/modules/auth/guards";
import { markCashReceived, transition } from "@/modules/order/order.service";
import { FAIL_REASONS } from "@/modules/order/schemas";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("depart") }),
  z.object({ action: z.literal("cash") }),
  z.object({ action: z.literal("delivered") }),
  z.object({ action: z.literal("failed"), reason: z.enum(FAIL_REASONS), detail: z.string().trim().max(200).optional() }),
]);

export const POST = route(async (req: NextRequest, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requirePermission("delivery.update");
  const { id } = await ctx.params;
  const input = await parseBody(req, schema);
  const order = await db.order.findUnique({ where: { id }, select: { courierId: true, paymentMethod: true } });
  if (!order) throw notFound("Pesanan tidak ditemukan.");
  // Couriers act only on their own assignments (PRD).
  if (user.role === "COURIER" && order.courierId !== user.id) throw forbidden("Pesanan ini bukan tugasmu.");
  const who = { actor: user.role, userId: user.id };

  switch (input.action) {
    case "depart":
      await transition(id, "OUT_FOR_DELIVERY", who);
      break;
    case "cash":
      await markCashReceived(id, user);
      break;
    case "delivered":
      await transition(id, "COMPLETED", who);
      break;
    case "failed": {
      if (input.reason === "Lainnya" && !input.detail) throw new AppError("Tulis alasan gagal antar.", 422);
      const reason = input.reason === "Lainnya" ? input.detail! : input.detail ? `${input.reason}: ${input.detail}` : input.reason;
      await transition(id, "DELIVERY_FAILED", who, {
        note: reason,
        data: { failReason: reason, cancelReason: order.paymentMethod === "PAY_AT_PLACE" ? "Gagal antar, bayar di tempat dibatalkan" : null },
      });
      break;
    }
  }
  return json({ ok: true });
});
