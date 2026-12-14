import type { Metadata } from "next";
import { PanelShell } from "@/components/staff/panel-shell";
import { requirePanel } from "@/modules/auth/guards";
import { ADMIN_ROLES, can } from "@/modules/auth/permissions";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin Sarifa" }, robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePanel(ADMIN_ROLES, "/admin");
  const links = [
    { href: "/admin", label: "Ringkasan" },
    { href: "/admin/pesanan", label: "Pesanan" },
    { href: "/admin/menu", label: "Menu" },
    ...(can(user.role, "promo.manage") ? [{ href: "/admin/voucher", label: "Voucher" }] : []),
    { href: "/admin/setoran", label: "Setoran" },
    { href: "/admin/laporan", label: "Laporan" },
    { href: "/admin/pengaturan", label: "Pengaturan" },
    ...(can(user.role, "users.manage") ? [{ href: "/admin/pengguna", label: "Pengguna" }] : []),
    { href: "/admin/audit", label: "Audit" },
    { href: "/outlet", label: "Antrean outlet" },
  ];
  return (
    <PanelShell user={user} area="Admin" links={links} wide>
      {children}
    </PanelShell>
  );
}
