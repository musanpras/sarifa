/** Brand constants that are safe for the client bundle. */
export const site = {
  name: "Sarifa",
  tagline: "Makanan & minuman, buka 24 jam di Pekanbaru",
  address: "Jl. Pelita, Komplek Wanagriya Blok H No. 4, Pekanbaru, Riau",
  city: "Pekanbaru",
  whatsappCs: process.env.NEXT_PUBLIC_WHATSAPP_CS ?? "",
  playStoreUrl: process.env.NEXT_PUBLIC_PLAY_STORE_URL ?? "",
  appStoreUrl: process.env.NEXT_PUBLIC_APP_STORE_URL ?? "",
};

export function whatsappLink(phone: string, text?: string) {
  const base = `https://wa.me/${phone}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}
