import { Price } from "@/components/site/bits";
import { cn } from "@/lib/utils";

type P = { subtotal: number; discount: number; tax: number; serviceFee: number; deliveryFee: number; deliverySubsidy: number; total: number };

/** Same order as the pricing engine: subtotal, discount, tax & fee, delivery, subsidy, total (FR-11). */
export function PriceSummary({
  pricing,
  type,
  voucherCode,
  className,
  totalLabel = "Total",
}: {
  pricing: P;
  type?: "PICKUP" | "DELIVERY";
  voucherCode?: string | null;
  className?: string;
  totalLabel?: string;
}) {
  return (
    <dl className={cn("space-y-2 text-sm", className)}>
      <Row label="Subtotal" value={<Price amount={pricing.subtotal} />} />
      {pricing.discount > 0 ? (
        <Row
          label={`Diskon${voucherCode ? ` (${voucherCode})` : ""}`}
          value={
            <span className="text-daun">
              - <Price amount={pricing.discount} />
            </span>
          }
        />
      ) : null}
      {pricing.tax > 0 ? <Row label="Pajak" value={<Price amount={pricing.tax} />} /> : null}
      {pricing.serviceFee > 0 ? <Row label="Biaya layanan" value={<Price amount={pricing.serviceFee} />} /> : null}
      {type === "DELIVERY" ? <Row label="Ongkir" value={pricing.deliveryFee === 0 ? <span className="font-semibold text-daun">Gratis</span> : <Price amount={pricing.deliveryFee} />} /> : null}
      {pricing.deliverySubsidy > 0 ? (
        <Row
          label="Subsidi ongkir"
          value={
            <span className="text-daun">
              - <Price amount={pricing.deliverySubsidy} />
            </span>
          }
        />
      ) : null}
      <div className="flex items-baseline justify-between border-t border-border pt-3">
        <dt className="font-semibold">{totalLabel}</dt>
        <dd className="font-display text-2xl font-semibold">
          <Price amount={pricing.total} />
        </dd>
      </div>
    </dl>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
