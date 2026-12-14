/** Typed view of Outlet.paymentSettings JSON (FR-17). Defaults match the PRD launch values. */
export type PaymentSettings = {
  payAtPlace: { pickup: boolean; delivery: boolean };
  online: { QRIS_EWALLET: boolean; VA: boolean };
};

export const DEFAULT_PAYMENT_SETTINGS: PaymentSettings = {
  payAtPlace: { pickup: true, delivery: true },
  online: { QRIS_EWALLET: true, VA: true },
};

export function parsePaymentSettings(v: unknown): PaymentSettings {
  const o = (v && typeof v === "object" ? v : {}) as Partial<PaymentSettings>;
  return {
    payAtPlace: {
      pickup: o.payAtPlace?.pickup ?? DEFAULT_PAYMENT_SETTINGS.payAtPlace.pickup,
      delivery: o.payAtPlace?.delivery ?? DEFAULT_PAYMENT_SETTINGS.payAtPlace.delivery,
    },
    online: {
      QRIS_EWALLET: o.online?.QRIS_EWALLET ?? DEFAULT_PAYMENT_SETTINGS.online.QRIS_EWALLET,
      VA: o.online?.VA ?? DEFAULT_PAYMENT_SETTINGS.online.VA,
    },
  };
}

export type PaymentOptions = {
  payAtPlace: boolean;
  online: { QRIS_EWALLET: boolean; VA: boolean };
  /** shown when online payment is unavailable */
  onlineNotice: string | null;
};

export function paymentOptionsFor(settings: PaymentSettings, type: "PICKUP" | "DELIVERY", gatewayReady: boolean): PaymentOptions {
  const payAtPlace = type === "PICKUP" ? settings.payAtPlace.pickup : settings.payAtPlace.delivery;
  const online = gatewayReady ? settings.online : { QRIS_EWALLET: false, VA: false };
  const anyOnline = online.QRIS_EWALLET || online.VA;
  return {
    payAtPlace,
    online,
    onlineNotice: gatewayReady ? null : anyOnline ? null : "Pembayaran online sedang tidak tersedia. Silakan bayar di tempat.",
  };
}

/** Seed fallback when SEED_OUTLET_COORDS is empty (prisma/seed.ts). The admin overview warns while it is still in use. */
export const PLACEHOLDER_COORDS = { lat: 0.5071, lng: 101.4478 };
