import type { Metadata } from "next";
import { PanelShell } from "@/components/staff/panel-shell";
import { requirePanel } from "@/modules/auth/guards";
import { can, OUTLET_PANEL_ROLES } from "@/modules/auth/permissions";

export const metadata: Metadata = { title: "Panel outlet", robots: { index: false, follow: false } };

export default async function OutletLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePanel(OUTLET_PANEL_ROLES, "/outlet");
  const links = [{ href: "/outlet", label: "Antrean" }, { href: "/outlet/menu", label: "Stok menu" }, ...(can(user.role, "report.view") ? [{ href: "/admin", label: "Admin" }] : [])];
  return (
    <PanelShell user={user} area="Outlet" links={links} wide>
      {children}
    </PanelShell>
  );
}
