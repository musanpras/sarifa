import type { Metadata } from "next";
import { PanelShell } from "@/components/staff/panel-shell";
import { requirePanel } from "@/modules/auth/guards";

export const metadata: Metadata = { title: "Panel kurir", robots: { index: false, follow: false } };

export default async function CourierLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePanel(["COURIER"], "/kurir");
  return (
    <PanelShell user={user} area="Kurir" links={[{ href: "/kurir", label: "Tugas" }]}>
      {children}
    </PanelShell>
  );
}
