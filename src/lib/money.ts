const formatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
  minimumFractionDigits: 0,
});

/** Rp 25.000 (non-breaking space between Rp and the amount, as id-ID formats it). */
export function formatRupiah(amount: number): string {
  return formatter.format(Math.round(amount)).replace(/ /g, " ");
}
