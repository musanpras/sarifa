import { appUrl } from "@/lib/app-url";
import Image from "next/image";
import Link from "next/link";
import { Bike, MapPin, ShoppingBag } from "lucide-react";
import { CopyCode } from "@/components/home/copy-code";
import { Notice, Price } from "@/components/site/bits";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { site, whatsappLink } from "@/lib/site";
import { formatDate } from "@/lib/time";
import { getMenu, getOutletStatus } from "@/modules/catalog/catalog.service";
import { DAY_LABEL, is24Hours, parseHours } from "@/modules/delivery/hours";
import { DAY_KEYS } from "@/lib/time";

export default async function HomePage() {
  const now = new Date();
  const { outlet, state } = await getOutletStatus(now);
  const [menu, promos, appPromos] = await Promise.all([
    getMenu(outlet.id),
    db.voucher.findMany({
      where: { isActive: true, appOnly: false, startsAt: { lte: now }, endsAt: { gt: now }, description: { not: "" }, OR: [{ outletId: null }, { outletId: outlet.id }] },
      orderBy: { endsAt: "asc" },
      take: 3,
    }),
    db.voucher.count({ where: { isActive: true, appOnly: true, startsAt: { lte: now }, endsAt: { gt: now } } }),
  ]);
  const hours = parseHours(outlet.operatingHours);
  const allDay = is24Hours(hours);
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${outlet.lat},${outlet.lng}`;
  const freeDelivery = outlet.deliveryFeePerKm === 0;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Restaurant",
    name: site.name,
    servesCuisine: ["Indonesia"],
    priceRange: "Rp",
    address: { "@type": "PostalAddress", streetAddress: "Jl. Pelita, Komplek Wanagriya Blok H No. 4", addressLocality: "Pekanbaru", addressRegion: "Riau", addressCountry: "ID" },
    geo: { "@type": "GeoCoordinates", latitude: outlet.lat, longitude: outlet.lng },
    url: appUrl(),
    hasMenu: `${appUrl()}/menu`,
    acceptsReservations: false,
    openingHoursSpecification: allDay
      ? [{ "@type": "OpeningHoursSpecification", dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"], opens: "00:00", closes: "23:59" }]
      : undefined,
    ...(outlet.photoUrl ? { image: outlet.photoUrl } : {}),
  };

  return (
    <div className="pt-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      <section aria-labelledby="judul" className="grid gap-6 sm:grid-cols-[1.1fr_1fr] sm:items-end">
        <div className="order-2 sm:order-1">
          <p className="text-sm font-semibold text-primary">{allDay ? "Buka 24 jam, setiap hari" : "Pesan online, ambil tanpa antre"}</p>
          <h1 id="judul" className="mt-2 font-display text-[44px] leading-[1.02] font-semibold tracking-tight sm:text-6xl">
            {allDay ? "Lapar jam berapa pun, Sarifa siap." : "Pesan Sarifa dari HP, tanpa antre."}
          </h1>
          <p className="mt-4 max-w-md text-base text-muted-foreground">Pesan dari HP, ambil sendiri tanpa antre di kasir, atau minta diantar kurir Sarifa ke rumah di Pekanbaru.</p>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row">
            <Button asChild size="lg" className="sm:min-w-44">
              <Link href="/menu">Pesan sekarang</Link>
            </Button>
            <Button asChild variant="outline" size="lg">
              <a href={mapsUrl} target="_blank" rel="noopener">
                <MapPin aria-hidden /> Lihat lokasi outlet
              </a>
            </Button>
          </div>
          {state.message ? (
            <Notice tone="warn" className="mt-4">
              {state.message}
            </Notice>
          ) : null}
        </div>

        <div className="order-1 sm:order-2">
          {outlet.photoUrl ? (
            <Image
              src={outlet.photoUrl}
              alt="Outlet Sarifa di Jl. Pelita, Pekanbaru"
              width={720}
              height={540}
              priority
              fetchPriority="high"
              sizes="(min-width: 640px) 45vw, 100vw"
              className="aspect-[4/3] w-full rounded-2xl object-cover"
            />
          ) : (
            // No outlet photo uploaded yet: show the address card instead of a stock image.
            <div className="rounded-2xl bg-primary p-6 text-primary-foreground">
              <p className="font-display text-5xl leading-none font-semibold">Sarifa</p>
              <div className="my-5 h-px bg-primary-foreground/30" />
              <p className="text-sm text-primary-foreground/90">{outlet.address}</p>
            </div>
          )}
        </div>
      </section>

      {promos.length > 0 ? (
        <section aria-labelledby="promo" className="mt-12">
          <h2 id="promo" className="font-display text-2xl">
            Promo yang sedang jalan
          </h2>
          <ul className="mt-4 space-y-3">
            {promos.map((p) => (
              <li key={p.id} className="overflow-hidden rounded-xl border border-kunyit/60 bg-kunyit-soft">
                <div className="flex items-start justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="font-semibold">{p.description}</p>
                    <p className="mt-1 text-xs text-[#6b4708]">
                      Berlaku sampai {formatDate(p.endsAt)}
                      {p.minSubtotal > 0 ? (
                        <>
                          {" "}
                          · min. belanja <Price amount={p.minSubtotal} />
                        </>
                      ) : null}
                    </p>
                  </div>
                  <CopyCode code={p.code} />
                </div>
                <div className="perforation mx-4 [&::after]:bg-background [&::before]:bg-background" />
                <p className="ticket-code px-4 py-2.5 font-mono text-sm font-semibold">{p.code}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {appPromos > 0 ? <p className="mt-6 text-sm text-muted-foreground">Ada promo khusus aplikasi Sarifa. Aplikasinya sedang disiapkan.</p> : null}

      <section aria-labelledby="cara" className="mt-12">
        <h2 id="cara" className="font-display text-2xl">
          Ambil sendiri atau diantar
        </h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-border bg-card p-5">
            <ShoppingBag aria-hidden className="size-5 text-primary" />
            <p className="mt-3 font-semibold">Pickup</p>
            <p className="mt-1 text-sm text-muted-foreground">Pesan sekarang atau jadwalkan per {outlet.slotIntervalMinutes} menit sampai 24 jam ke depan. Tunjukkan kode pesanan di kasir.</p>
          </div>
          <div className="rounded-xl border border-border bg-card p-5">
            <Bike aria-hidden className="size-5 text-primary" />
            <p className="mt-3 font-semibold">Delivery dalam Pekanbaru</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Diantar kurir Sarifa sampai {outlet.deliveryRadiusKm.toLocaleString("id-ID")} km dari outlet.{" "}
              {freeDelivery ? (
                "Ongkir saat ini gratis."
              ) : (
                <>
                  Ongkir <Price amount={outlet.deliveryFeePerKm} /> per km.
                </>
              )}
              {!state.deliveryOpen && state.open ? " Delivery sedang tutup sementara." : ""}
            </p>
          </div>
        </div>
      </section>

      {menu.length > 0 ? (
        <section aria-labelledby="kategori" className="mt-12">
          <div className="flex items-baseline justify-between">
            <h2 id="kategori" className="font-display text-2xl">
              Menu
            </h2>
            <Link href="/menu" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary underline-offset-4 hover:underline">
              Lihat semua menu
            </Link>
          </div>
          <ul className="mt-2 divide-y divide-border border-y border-border">
            {menu.map((c) => (
              <li key={c.id}>
                <Link href={`/menu#kategori-${c.id}`} className="flex min-h-14 items-center justify-between gap-3 py-3 hover:text-primary">
                  <span className="font-semibold">{c.name}</span>
                  <span className="text-sm text-muted-foreground">{c.items.length} menu</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="info" className="mt-12 grid gap-6 sm:grid-cols-2">
        <div>
          <h2 id="info" className="font-display text-2xl">
            Jam buka
          </h2>
          {allDay ? (
            <p className="mt-2 text-muted-foreground">Setiap hari, 24 jam.</p>
          ) : (
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
              {DAY_KEYS.map((d) => (
                <div key={d} className="contents">
                  <dt className="text-muted-foreground">{DAY_LABEL[d]}</dt>
                  <dd className="tabular">{hours[d].closed ? "Tutup" : `${hours[d].open} - ${hours[d].close}`}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
        <div>
          <h2 className="font-display text-2xl">Ada pertanyaan?</h2>
          <p className="mt-2 text-muted-foreground">{outlet.address}</p>
          {site.whatsappCs ? (
            <Button asChild variant="outline" className="mt-4">
              <a href={whatsappLink(site.whatsappCs, "Halo Sarifa, saya mau bertanya.")} target="_blank" rel="noopener">
                Chat WhatsApp CS
              </a>
            </Button>
          ) : null}
        </div>
      </section>
    </div>
  );
}
