import type { Metadata } from "next";
import { MenuBrowser } from "@/components/menu/menu-browser";
import { getMenu, getOutletStatus, toPublicMenu } from "@/modules/catalog/catalog.service";

export const metadata: Metadata = {
  title: "Menu",
  description: "Daftar menu makanan, minuman dan camilan Sarifa dengan harga online. Pesan untuk pickup atau delivery di Pekanbaru.",
  alternates: { canonical: "/menu" },
};

export default async function MenuPage() {
  const { outlet, state } = await getOutletStatus();
  const menu = toPublicMenu(await getMenu(outlet.id));
  return (
    <>
      <h1 className="pt-6 font-display text-4xl font-semibold tracking-tight">Menu Sarifa</h1>
      <p className="mt-1 text-sm text-muted-foreground">Harga online. Item abu-abu sedang habis.</p>
      <MenuBrowser menu={menu} storeOpen={state.open} storeMessage={state.message} />
    </>
  );
}
