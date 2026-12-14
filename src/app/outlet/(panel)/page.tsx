import { OutletBoard } from "@/components/staff/outlet-board";
import { requirePanel } from "@/modules/auth/guards";
import { can, OUTLET_PANEL_ROLES } from "@/modules/auth/permissions";

export default async function OutletPage() {
  const user = await requirePanel(OUTLET_PANEL_ROLES, "/outlet");
  return <OutletBoard canAssign={can(user.role, "order.assignCourier")} />;
}
