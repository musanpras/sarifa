/** Sarifa operates in Pekanbaru, which is on WIB (UTC+7, no daylight saving). */
export const TIMEZONE = "Asia/Jakarta";
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

export const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
export type DayKey = (typeof DAY_KEYS)[number];

/** Parts of the given instant as seen on a WIB wall clock. */
export function wibParts(date: Date) {
  const d = new Date(date.getTime() + WIB_OFFSET_MS);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    weekday: DAY_KEYS[d.getUTCDay()],
  };
}

/** YYYY-MM-DD for the WIB calendar day of `date`. */
export function wibDateKey(date: Date): string {
  const p = wibParts(date);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/** UTC instants bounding a WIB calendar day given as YYYY-MM-DD. */
export function wibDayRange(dateKey: string): { start: Date; end: Date } {
  const [y, m, d] = dateKey.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 1, d) - WIB_OFFSET_MS);
  return { start, end: new Date(start.getTime() + 24 * 60 * 60 * 1000) };
}

/** UTC instants bounding the WIB calendar month containing `date`. */
export function wibMonthRange(date: Date): { start: Date; end: Date } {
  const p = wibParts(date);
  const start = new Date(Date.UTC(p.year, p.month - 1, 1) - WIB_OFFSET_MS);
  const end = new Date(Date.UTC(p.year, p.month, 1) - WIB_OFFSET_MS);
  return { start, end };
}

export function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60_000);
}

const timeFmt = new Intl.DateTimeFormat("id-ID", { timeZone: TIMEZONE, hour: "2-digit", minute: "2-digit" });
const dateTimeFmt = new Intl.DateTimeFormat("id-ID", {
  timeZone: TIMEZONE,
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});
const dateFmt = new Intl.DateTimeFormat("id-ID", { timeZone: TIMEZONE, day: "numeric", month: "long", year: "numeric" });

export const formatTime = (d: Date | string) => timeFmt.format(new Date(d)).replace(".", ":");
export const formatDateTime = (d: Date | string) => dateTimeFmt.format(new Date(d)).replace(/(\d{2})\.(\d{2})$/, "$1:$2");
export const formatDate = (d: Date | string) => dateFmt.format(new Date(d));

/** "YYYY-MM-DDTHH:mm" from an <input type="datetime-local">, read as WIB. */
export function parseWibLocal(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const d = new Date(`${value}:00+07:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Inverse of parseWibLocal, for defaultValue of a datetime-local input. */
export function toWibLocal(date: Date): string {
  const p = new Date(date.getTime() + 7 * 3600_000).toISOString();
  return p.slice(0, 16);
}
