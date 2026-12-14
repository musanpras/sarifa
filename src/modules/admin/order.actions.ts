"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { notFound } from "@/lib/errors";
import { assertOutletScope, requirePermission } from "@/modules/auth/guards";
import { markRefund, transition } from "@/modules/order/order.service";
import { f, formToObject, handle, type FormState } from "./action-utils";

async function scopedOrder(id: string, permission: "order.adminCancel" | "order.refund") {
  const user = await requirePermission(permission);
  const order = await db.order.findUnique({ where: { id }, select: { id: true, outletId: true, total: true, refundedAmount: true } });
  if (!order) throw notFound("Pesanan tidak ditemukan.");
  assertOutletScope(user, order.outletId);
  return { user, order };
}

/** Admin cancel (FR-27). Paid online orders automatically become "perlu refund". */
export async function adminCancelOrder(orderId: string, _: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    const { user } = await scopedOrder(orderId, "order.adminCancel");
    const { reason } = z.object({ reason: f.required("Alasan", 200) }).parse(formToObject(form));
    await transition(orderId, "CANCELLED", { actor: user.role, userId: user.id }, { note: `Dibatalkan admin: ${reason}`, data: { cancelReason: reason } });
    revalidatePath(`/admin/pesanan/${orderId}`);
    return { ok: true, message: "Pesanan dibatalkan." };
  });
}

/** Record a refund already sent from the Midtrans dashboard (full or partial). */
export async function recordRefund(orderId: string, _: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    const { user } = await scopedOrder(orderId, "order.refund");
    const { amount, reason } = z.object({ amount: f.rupiah("Nominal"), reason: f.required("Alasan", 200) }).parse(formToObject(form));
    await markRefund(orderId, amount, reason, user);
    revalidatePath(`/admin/pesanan/${orderId}`);
    revalidatePath("/admin/pesanan");
    return { ok: true, message: "Refund dicatat dan pelanggan diberi tahu." };
  });
}
