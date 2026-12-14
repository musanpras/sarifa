import { cn } from "@/lib/utils";

export function PageHeader({ title, description, children }: { title: string; description?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 pb-5">
      <div className="min-w-0">
        <h1 className="font-display text-3xl leading-tight">{title}</h1>
        {description ? <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {children ? <div className="flex flex-wrap gap-2">{children}</div> : null}
    </div>
  );
}

export function Panel({ title, description, children, className, actions }: { title?: string; description?: string; children: React.ReactNode; className?: string; actions?: React.ReactNode }) {
  return (
    <section className={cn("rounded-xl border border-border bg-card", className)}>
      {title ? (
        <header className="flex flex-wrap items-start justify-between gap-2 border-b border-border px-4 py-3">
          <div>
            <h2 className="font-semibold">{title}</h2>
            {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
          </div>
          {actions}
        </header>
      ) : null}
      <div className="p-4">{children}</div>
    </section>
  );
}

export function Stat({ label, value, sub }: { label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-card px-4 py-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="tabular mt-1 font-display text-2xl">{value}</p>
      {sub ? <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p> : null}
    </div>
  );
}

export function Table({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-x-auto rounded-xl border border-border bg-card", className)}>
      <table className="w-full min-w-[640px] text-sm [&_td]:px-3 [&_td]:py-2.5 [&_th]:px-3 [&_th]:py-2.5 [&_th]:text-left [&_th]:text-xs [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-wide [&_th]:text-muted-foreground [&_thead]:border-b [&_thead]:border-border [&_tbody_tr]:border-b [&_tbody_tr]:border-border/70 [&_tbody_tr:last-child]:border-0">
        {children}
      </table>
    </div>
  );
}

export function Pill({ tone = "plain", children }: { tone?: "ok" | "warn" | "bad" | "plain" | "ink"; children: React.ReactNode }) {
  const tones = { ok: "bg-daun-soft text-daun", warn: "bg-kunyit-soft text-[#6b4708]", bad: "bg-cabai-soft text-destructive", plain: "bg-muted text-foreground", ink: "bg-foreground text-background" };
  return <span className={cn("inline-flex h-6 items-center whitespace-nowrap rounded-md px-2 text-xs font-semibold", tones[tone])}>{children}</span>;
}

/** Native select styled like our inputs. Native is faster and more reliable on staff tablets. */
export function Select({ className, ...props }: React.ComponentProps<"select">) {
  return <select className={cn("h-11 w-full rounded-lg border border-input bg-card px-3 text-base outline-none focus-visible:ring-3 focus-visible:ring-ring/30 sm:text-sm", className)} {...props} />;
}

export function Check({ label, hint, className, ...props }: React.ComponentProps<"input"> & { label: string; hint?: string }) {
  return (
    <label className={cn("flex min-h-11 cursor-pointer items-start gap-3 py-1.5", className)}>
      <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-[var(--primary)]" {...props} />
      <span className="text-sm">
        <span className="font-medium">{label}</span>
        {hint ? <span className="block text-xs text-muted-foreground">{hint}</span> : null}
      </span>
    </label>
  );
}

export function PaymentPill({ method, status }: { method: string; status: string }) {
  const label: Record<string, string> = {
    UNPAID: method === "PAY_AT_PLACE" ? "Bayar di tempat" : "Belum bayar",
    PENDING: "Proses bayar",
    PAID: "Lunas",
    FAILED: "Gagal",
    EXPIRED: "Kedaluwarsa",
    REFUND_REQUIRED: "Perlu refund",
    PARTIALLY_REFUNDED: "Refund sebagian",
    REFUNDED: "Direfund",
  };
  const tone = status === "PAID" ? "ok" : status === "REFUND_REQUIRED" ? "bad" : status === "UNPAID" || status === "PENDING" ? "warn" : "plain";
  return <Pill tone={tone}>{label[status] ?? status}</Pill>;
}
