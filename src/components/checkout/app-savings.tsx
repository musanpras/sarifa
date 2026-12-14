import { Price } from "@/components/site/bits";
import { site } from "@/lib/site";

/** FR-12: "Hemat Rp X lewat app", computed on the server from this cart. Hidden when X = 0. */
export function AppSavings({ amount }: { amount: number }) {
  if (amount <= 0) return null;
  const hasStore = site.playStoreUrl || site.appStoreUrl;
  return (
    <div className="rounded-lg border border-kunyit/60 bg-kunyit-soft px-4 py-3 text-sm">
      <p>
        <span className="font-semibold">
          Hemat <Price amount={amount} /> lewat aplikasi Sarifa
        </span>{" "}
        untuk keranjang ini.
      </p>
      {hasStore ? (
        <div className="mt-2 flex flex-wrap gap-x-4">
          {site.playStoreUrl ? (
            <a className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4" href={site.playStoreUrl} target="_blank" rel="noopener">
              Unduh di Google Play
            </a>
          ) : null}
          {site.appStoreUrl ? (
            <a className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4" href={site.appStoreUrl} target="_blank" rel="noopener">
              Unduh di App Store
            </a>
          ) : null}
        </div>
      ) : (
        <p className="mt-1 text-[#6b4708]">Aplikasinya segera hadir. Pesanan lewat website tetap kami layani seperti biasa.</p>
      )}
    </div>
  );
}
