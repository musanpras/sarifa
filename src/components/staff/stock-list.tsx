"use client";

import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/site/bits";
import { api, ApiError } from "@/lib/api-client";
import { cn } from "@/lib/utils";

type Choice = { id: string; name: string; isAvailable: boolean };
type Item = { id: string; name: string; isAvailable: boolean; optionGroups: { id: string; name: string; choices: Choice[] }[] };
type Category = { id: string; name: string; items: Item[] };

export function StockList({ categories }: { categories: Category[] }) {
  const [state, setState] = useState<Record<string, boolean>>(() => {
    const s: Record<string, boolean> = {};
    for (const c of categories)
      for (const i of c.items) {
        s[i.id] = i.isAvailable;
        for (const g of i.optionGroups) for (const ch of g.choices) s[ch.id] = ch.isAvailable;
      }
    return s;
  });
  const [query, setQuery] = useState("");

  const m = useMutation({
    mutationFn: ({ id, kind, isAvailable }: { id: string; kind: "item" | "choice"; isAvailable: boolean }) => api(`/api/outlet/items/${id}`, { method: "POST", json: { kind, isAvailable } }),
    onMutate: ({ id, isAvailable }) => setState((s) => ({ ...s, [id]: isAvailable })),
    onError: (e, { id, isAvailable }) => {
      setState((s) => ({ ...s, [id]: !isAvailable }));
      toast.error(e instanceof ApiError ? e.message : "Gagal menyimpan.");
    },
  });

  const q = query.trim().toLowerCase();
  const filtered = categories.map((c) => ({ ...c, items: c.items.filter((i) => !q || i.name.toLowerCase().includes(q)) })).filter((c) => c.items.length > 0);
  const soldOut = Object.values(state).filter((v) => !v).length;

  if (categories.length === 0) return <EmptyState className="mt-6" title="Menu masih kosong" body="Admin menambahkan menu dari panel admin." />;

  return (
    <div className="mt-5">
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari menu"
          aria-label="Cari menu"
          className="h-11 min-w-0 flex-1 rounded-lg border border-input bg-card px-3 text-base outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
        />
        <span className="text-sm text-muted-foreground">{soldOut > 0 ? `${soldOut} ditandai habis` : "Semua tersedia"}</span>
      </div>
      {filtered.map((c) => (
        <section key={c.id} className="mt-6">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{c.name}</h2>
          <ul className="mt-2 divide-y divide-border rounded-xl border border-border bg-card">
            {c.items.map((i) => (
              <li key={i.id} className="px-4 py-2">
                <Row label={i.name} strong available={state[i.id]} onChange={(v) => m.mutate({ id: i.id, kind: "item", isAvailable: v })} />
                {i.optionGroups.map((g) => (
                  <div key={g.id} className="mb-1 ml-3 border-l-2 border-border pl-3">
                    <p className="pt-1 text-xs font-semibold text-muted-foreground">{g.name}</p>
                    {g.choices.map((ch) => (
                      <Row key={ch.id} label={ch.name} available={state[ch.id]} disabled={!state[i.id]} onChange={(v) => m.mutate({ id: ch.id, kind: "choice", isAvailable: v })} />
                    ))}
                  </div>
                ))}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {filtered.length === 0 ? <p className="mt-8 text-center text-sm text-muted-foreground">Tidak ada menu yang cocok.</p> : null}
    </div>
  );
}

function Row({ label, available, strong, disabled, onChange }: { label: string; available: boolean; strong?: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center gap-3 py-1">
      <span className={cn("min-w-0 flex-1", strong ? "font-semibold" : "text-sm", !available && "text-muted-foreground line-through decoration-1")}>{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={available}
        aria-label={`${label}: ${available ? "tersedia" : "habis"}`}
        disabled={disabled}
        onClick={() => onChange(!available)}
        className={cn(
          "h-11 min-w-24 rounded-lg border px-3 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40",
          available ? "border-daun/30 bg-daun-soft text-daun" : "border-foreground bg-foreground text-background",
        )}
      >
        {available ? "Tersedia" : "Habis"}
      </button>
    </div>
  );
}
