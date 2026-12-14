import { cn } from "@/lib/utils";
import { formatRupiah } from "@/lib/money";

export function Price({ amount, className }: { amount: number; className?: string }) {
  return <span className={cn("tabular whitespace-nowrap", className)}>{formatRupiah(amount)}</span>;
}

/** Open/closed marker in the header. A real status, so it earns a badge. */
export function StoreChip({ open, label }: { open: boolean; label: string }) {
  return (
    <span className={cn("inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold", open ? "bg-kunyit-soft text-[#6b4708]" : "bg-muted text-muted-foreground")}>
      <span aria-hidden className={cn("size-2 rounded-full", open ? "bg-daun" : "bg-muted-foreground/60")} />
      {label}
    </span>
  );
}

/** Honest placeholder when a menu item has no photo yet: its initials, not a stock image. */
export function ItemInitials({ name, className }: { name: string; className?: string }) {
  const initials = name
    .replace(/\(.*?\)/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  return (
    <div aria-hidden className={cn("flex items-center justify-center bg-paper-deep font-display text-2xl text-primary/80", className)}>
      {initials}
    </div>
  );
}

export function EmptyState({ title, body, children, className }: { title: string; body?: string; children?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-xl border border-dashed border-input px-5 py-10 text-center", className)}>
      <p className="font-display text-xl">{title}</p>
      {body ? <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">{body}</p> : null}
      {children ? <div className="mt-5 flex justify-center gap-2">{children}</div> : null}
    </div>
  );
}

export function Notice({ tone = "info", title, children, className }: { tone?: "info" | "warn" | "error" | "ok"; title?: string; children?: React.ReactNode; className?: string }) {
  const tones = {
    info: "border-border bg-card",
    warn: "border-kunyit/50 bg-kunyit-soft",
    error: "border-destructive/30 bg-cabai-soft",
    ok: "border-daun/30 bg-daun-soft",
  };
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cn("rounded-lg border px-4 py-3 text-sm", tones[tone], className)}>
      {title ? <p className="font-semibold">{title}</p> : null}
      {children ? <div className={cn(title && "mt-0.5", "text-foreground/85")}>{children}</div> : null}
    </div>
  );
}

export function SectionHeading({ children, className, id }: { children: React.ReactNode; className?: string; id?: string }) {
  return (
    <h2 id={id} className={cn("font-display text-2xl leading-tight", className)}>
      {children}
    </h2>
  );
}
