import "server-only";
import { randomCode, randomToken } from "@/lib/crypto";
import { wibParts } from "@/lib/time";

/** SRF-YYMMDD-XXXX, date in WIB. 31^4 combinations per day; uniqueness is enforced by the DB. */
export function orderCode(now = new Date()): string {
  const p = wibParts(now);
  const ymd = `${String(p.year).slice(2)}${String(p.month).padStart(2, "0")}${String(p.day).padStart(2, "0")}`;
  return `SRF-${ymd}-${randomCode(4)}`;
}

export const trackingToken = () => randomToken(12);
