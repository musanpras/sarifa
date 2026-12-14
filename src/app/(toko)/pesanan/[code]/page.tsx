import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { OrderTracker } from "@/components/order/order-tracker";
import { getSessionUser } from "@/modules/auth/session";
import { getTrackedOrder } from "@/modules/order/order.service";
import { publicOrder } from "@/modules/order/public";

export const metadata: Metadata = { title: "Status pesanan", robots: { index: false, follow: false } };

export default async function OrderPage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ t?: string }> }) {
  const { code } = await params;
  const { t } = await searchParams;
  const order = await getTrackedOrder(code.toUpperCase(), t ?? null, await getSessionUser());
  if (!order) notFound();
  return <OrderTracker initial={publicOrder(order)} token={t ?? null} />;
}
