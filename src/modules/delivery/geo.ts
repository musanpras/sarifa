const EARTH_RADIUS_KM = 6371;
const rad = (deg: number) => (deg * Math.PI) / 180;

export type LatLng = { lat: number; lng: number };

/** Great-circle distance in km (haversine). Road distance is longer; the radius setting accounts for that. */
export function haversineKm(a: LatLng, b: LatLng): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export type DeliveryQuote = { ok: true; distanceKm: number; fee: number } | { ok: false; distanceKm: number; message: string };

export function quoteDelivery(outlet: LatLng & { deliveryRadiusKm: number; deliveryFeePerKm: number }, to: LatLng): DeliveryQuote {
  const distanceKm = Math.round(haversineKm(outlet, to) * 10) / 10;
  if (distanceKm > outlet.deliveryRadiusKm) {
    return {
      ok: false,
      distanceKm,
      message: `Alamat ini ${distanceKm.toLocaleString("id-ID")} km dari outlet, di luar area antar (maks. ${outlet.deliveryRadiusKm.toLocaleString("id-ID")} km). Pilih pickup atau alamat lain.`,
    };
  }
  return { ok: true, distanceKm, fee: Math.round(distanceKm * Math.max(0, outlet.deliveryFeePerKm)) };
}
