import Link from "next/link";
import { site, whatsappLink } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-border bg-paper-deep/60">
      <div className="mx-auto max-w-3xl px-4 py-10 pb-28 text-sm">
        <p className="font-display text-2xl text-primary">Sarifa</p>
        <p className="mt-2 max-w-xs text-muted-foreground">{site.address}</p>
        <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-1">
          <li>
            <Link href="/tentang" className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">
              Tentang Sarifa
            </Link>
          </li>
          <li>
            <Link href="/kebijakan-privasi" className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">
              Kebijakan Privasi
            </Link>
          </li>
          <li>
            <Link href="/syarat-ketentuan" className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">
              Syarat & Ketentuan
            </Link>
          </li>
          {site.whatsappCs ? (
            <li>
              <a href={whatsappLink(site.whatsappCs)} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">
                WhatsApp CS
              </a>
            </li>
          ) : null}
        </ul>
        <p className="mt-6 text-xs text-muted-foreground">
          Staf Sarifa?{" "}
          <Link href="/staf/masuk" className="inline-flex min-h-11 items-center font-semibold text-foreground underline underline-offset-4">
            Masuk ke panel
          </Link>
        </p>
      </div>
    </footer>
  );
}
