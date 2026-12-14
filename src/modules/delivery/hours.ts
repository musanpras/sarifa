import { DAY_KEYS, wibParts, type DayKey } from "@/lib/time";

export type DayHours = { open: string; close: string; closed: boolean };
export type OperatingHours = Record<DayKey, DayHours>;

export const ALWAYS_OPEN: OperatingHours = Object.fromEntries(DAY_KEYS.map((d) => [d, { open: "00:00", close: "24:00", closed: false }])) as OperatingHours;

export const DAY_LABEL: Record<DayKey, string> = {
  mon: "Senin",
  tue: "Selasa",
  wed: "Rabu",
  thu: "Kamis",
  fri: "Jumat",
  sat: "Sabtu",
  sun: "Minggu",
};

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + (m || 0);
};

export function parseHours(value: unknown): OperatingHours {
  if (!value || typeof value !== "object") return ALWAYS_OPEN;
  const out = { ...ALWAYS_OPEN };
  for (const d of DAY_KEYS) {
    const v = (value as Record<string, Partial<DayHours>>)[d];
    if (v && typeof v.open === "string" && typeof v.close === "string") {
      out[d] = { open: v.open, close: v.close, closed: Boolean(v.closed) };
    }
  }
  return out;
}

/** True when `date` falls inside the WIB opening hours. Supports overnight ranges (e.g. 16:00-02:00). */
export function isWithinHours(hours: OperatingHours, date: Date): boolean {
  const p = wibParts(date);
  const minute = p.hour * 60 + p.minute;
  const today = hours[p.weekday];
  if (!today.closed) {
    const open = toMinutes(today.open);
    const close = toMinutes(today.close);
    if (close > open && minute >= open && minute < close) return true;
    if (close <= open && minute >= open) return true; // overnight, before midnight
  }
  const yIdx = (DAY_KEYS.indexOf(p.weekday) + 6) % 7;
  const yesterday = hours[DAY_KEYS[yIdx]];
  if (!yesterday.closed) {
    const open = toMinutes(yesterday.open);
    const close = toMinutes(yesterday.close);
    if (close <= open && minute < close) return true; // overnight, after midnight
  }
  return false;
}

export function is24Hours(hours: OperatingHours): boolean {
  return DAY_KEYS.every((d) => !hours[d].closed && hours[d].open === "00:00" && hours[d].close === "24:00");
}

export type StoreState = {
  open: boolean;
  deliveryOpen: boolean;
  /** shown to the customer when something is closed */
  message: string | null;
};

export function storeState(o: { isOpen: boolean; isDeliveryOpen: boolean; operatingHours: unknown }, now: Date): StoreState {
  const hours = parseHours(o.operatingHours);
  if (!o.isOpen) return { open: false, deliveryOpen: false, message: "Sarifa sedang tutup sementara. Coba lagi nanti ya." };
  if (!isWithinHours(hours, now)) return { open: false, deliveryOpen: false, message: "Sarifa sedang di luar jam buka." };
  if (!o.isDeliveryOpen) return { open: true, deliveryOpen: false, message: "Delivery sedang tutup sementara. Pickup tetap bisa." };
  return { open: true, deliveryOpen: true, message: null };
}
