import { CourierBoard } from "@/components/staff/courier-board";
import { requirePanel } from "@/modules/auth/guards";

export default async function CourierPage() {
  await requirePanel(["COURIER"], "/kurir");
  return <CourierBoard />;
}
