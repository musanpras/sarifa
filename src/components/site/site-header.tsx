import Link from "next/link";
import { UserRound } from "lucide-react";
import { StoreChip } from "./bits";
import { CartButton } from "./cart-button";

export function SiteHeader({ open, statusLabel, signedIn }: { open: boolean; statusLabel: string; signedIn: boolean }) {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/95 pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex h-14 max-w-3xl items-center gap-2 px-4">
        <Link href="/" className="-ml-1 rounded-md px-1 font-display text-[26px] leading-none font-semibold tracking-tight text-primary" aria-label="Sarifa, ke beranda">
          Sarifa
        </Link>
        <StoreChip open={open} label={statusLabel} />
        <nav aria-label="Navigasi utama" className="ml-auto flex items-center">
          <Link href="/menu" className="hidden h-11 items-center rounded-lg px-3 text-sm font-semibold hover:bg-muted sm:inline-flex">
            Menu
          </Link>
          <Link href={signedIn ? "/akun" : "/masuk"} aria-label={signedIn ? "Akun saya" : "Masuk"} className="inline-flex size-11 items-center justify-center rounded-lg hover:bg-muted">
            <UserRound aria-hidden className="size-5" />
          </Link>
          <CartButton />
        </nav>
      </div>
    </header>
  );
}
