import { CartSync } from "@/components/cart/cart-sync";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { getSessionUser } from "@/modules/auth/session";
import { getOutletStatus } from "@/modules/catalog/catalog.service";
import { is24Hours, parseHours } from "@/modules/delivery/hours";

export const dynamic = "force-dynamic";

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const [{ outlet, state }, user] = await Promise.all([getOutletStatus(), getSessionUser()]);
  const label = state.open ? (is24Hours(parseHours(outlet.operatingHours)) ? "Buka 24 jam" : "Buka") : "Tutup";
  const signedIn = user?.role === "CUSTOMER";
  return (
    <>
      <a href="#konten" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-card focus:px-3 focus:py-2">
        Langsung ke konten
      </a>
      <SiteHeader open={state.open} statusLabel={label} signedIn={signedIn} />
      <CartSync signedIn={signedIn} />
      <main id="konten" className="mx-auto w-full max-w-3xl px-4">
        {children}
      </main>
      <SiteFooter />
    </>
  );
}
