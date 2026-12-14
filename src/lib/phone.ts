/**
 * Normalize an Indonesian mobile number to 62xxxxxxxxxx.
 * Accepts 08xx, +628xx, 628xx, 8xx. Returns null when it is not a plausible mobile number.
 */
export function normalizePhone(input: string): string | null {
  const digits = input.replace(/[^\d]/g, "");
  let n = digits;
  if (n.startsWith("0")) n = "62" + n.slice(1);
  else if (n.startsWith("8")) n = "62" + n;
  if (!n.startsWith("628")) return null;
  if (n.length < 10 || n.length > 15) return null;
  return n;
}

/** 6281234567890 -> 0812-3456-7890 for display. */
export function formatPhone(phone: string | null | undefined): string {
  if (!phone) return "-";
  if (!phone.startsWith("62")) return phone;
  const local = "0" + phone.slice(2);
  return local.replace(/(\d{4})(\d{4})(\d+)/, "$1-$2-$3");
}

/** Mask the middle digits: 0812-****-7890. */
export function maskPhone(phone: string | null | undefined): string {
  const f = formatPhone(phone);
  return f.replace(/-(\d{4})-/, "-****-");
}
