import "server-only";
import { env } from "@/lib/env";
import { formatRupiah } from "@/lib/money";
import { formatDateTime } from "@/lib/time";
import { sendSafely } from "./provider";

export type NotifyOrder = {
  code: string;
  trackingToken: string;
  contactName: string;
  contactPhone: string | null;
  type: "PICKUP" | "DELIVERY";
  total: number;
  scheduledAt?: Date | null;
  cancelReason?: string | null;
  refundedAmount?: number;
};

export type OrderNotice =
  | { kind: "CREATED_AWAITING_PAYMENT"; payUrl: string; dueAt: Date }
  | { kind: "PLACED" }
  | { kind: "PAID" }
  | { kind: "ACCEPTED" }
  | { kind: "REJECTED" }
  | { kind: "CANCELLED" }
  | { kind: "READY_FOR_PICKUP" }
  | { kind: "OUT_FOR_DELIVERY" }
  | { kind: "REFUND"; amount: number };

export function trackingUrl(o: Pick<NotifyOrder, "code" | "trackingToken">) {
  return `${env().APP_URL}/pesanan/${o.code}?t=${o.trackingToken}`;
}

export function orderMessage(o: NotifyOrder, n: OrderNotice): string {
  const first = o.contactName.split(" ")[0];
  const link = trackingUrl(o);
  switch (n.kind) {
    case "CREATED_AWAITING_PAYMENT":
      return `Halo ${first}, pesanan Sarifa ${o.code} sebesar ${formatRupiah(o.total)} menunggu pembayaran sampai ${formatDateTime(n.dueAt)} WIB.\nBayar: ${n.payUrl}\nLacak: ${link}`;
    case "PLACED":
      return `Halo ${first}, pesanan Sarifa ${o.code} sudah masuk ke outlet dan menunggu konfirmasi.\nLacak: ${link}`;
    case "PAID":
      return `Pembayaran pesanan ${o.code} (${formatRupiah(o.total)}) sudah kami terima. Pesanan diteruskan ke outlet.\nLacak: ${link}`;
    case "ACCEPTED":
      return `Pesanan ${o.code} diterima outlet dan segera disiapkan.${o.scheduledAt ? ` Jadwal ambil: ${formatDateTime(o.scheduledAt)} WIB.` : ""}\nLacak: ${link}`;
    case "REJECTED":
      return `Maaf, pesanan ${o.code} tidak bisa kami proses. Alasan: ${o.cancelReason ?? "-"}. Jika sudah membayar online, dana akan dikembalikan.\nDetail: ${link}`;
    case "CANCELLED":
      return `Pesanan ${o.code} dibatalkan. Alasan: ${o.cancelReason ?? "-"}. Jika sudah membayar online, dana akan dikembalikan.\nDetail: ${link}`;
    case "READY_FOR_PICKUP":
      return `Pesanan ${o.code} sudah siap diambil di Sarifa. Tunjukkan kode pesanan ke kasir ya.\nDetail: ${link}`;
    case "OUT_FOR_DELIVERY":
      return `Pesanan ${o.code} sedang diantar kurir Sarifa ke alamatmu.\nLacak: ${link}`;
    case "REFUND":
      return `Refund ${formatRupiah(n.amount)} untuk pesanan ${o.code} sedang diproses ke metode pembayaran asal.\nDetail: ${link}`;
  }
}

/** WhatsApp to the customer. Never throws. Web customers get only the important statuses (PRD). */
export async function notifyCustomer(o: NotifyOrder, n: OrderNotice) {
  if (!o.contactPhone) return false;
  return sendSafely({ to: o.contactPhone, kind: "notification", body: orderMessage(o, n) });
}

/** Alert to the owner (payment after cancellation, etc). */
export async function notifyOwner(text: string) {
  const to = env().OWNER_WHATSAPP || env().NEXT_PUBLIC_WHATSAPP_CS;
  if (!to) return false;
  return sendSafely({ to, kind: "alert", body: `[Sarifa] ${text}` });
}
