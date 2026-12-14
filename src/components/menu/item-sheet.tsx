"use client";

import Image from "next/image";
import { useMemo, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { toast } from "sonner";
import { cart } from "@/components/cart/cart-store";
import { ItemInitials, Price } from "@/components/site/bits";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { groupBounds, validateOptions } from "@/modules/cart/options";
import type { PublicMenuItem } from "@/modules/catalog/catalog.service";

export function QtyStepper({ value, onChange, min = 1, label }: { value: number; onChange: (n: number) => void; min?: number; label: string }) {
  return (
    <div className="flex items-center rounded-lg border border-input bg-card" role="group" aria-label={label}>
      <button
        type="button"
        className="inline-flex size-11 items-center justify-center rounded-l-lg hover:bg-muted disabled:opacity-40"
        onClick={() => onChange(value - 1)}
        disabled={value <= min}
        aria-label="Kurangi"
      >
        <Minus aria-hidden className="size-4" />
      </button>
      <span className="tabular w-8 text-center font-semibold" aria-live="polite">
        {value}
      </span>
      <button
        type="button"
        className="inline-flex size-11 items-center justify-center rounded-r-lg hover:bg-muted disabled:opacity-40"
        onClick={() => onChange(value + 1)}
        disabled={value >= 50}
        aria-label="Tambah"
      >
        <Plus aria-hidden className="size-4" />
      </button>
    </div>
  );
}

export function ItemSheet({ item, onClose, storeOpen }: { item: PublicMenuItem | null; onClose: () => void; storeOpen: boolean }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState("");
  const [showErrors, setShowErrors] = useState(false);

  // Reset when a different item opens (state adjusted during render, not in an effect).
  const [shownItem, setShownItem] = useState<PublicMenuItem | null>(null);
  if (item !== shownItem) {
    setShownItem(item);
    if (item) {
      // Preselect the first available choice of single-choice required groups.
      setPicked(
        item.optionGroups
          .filter((g) => g.required && g.maxSelect === 1)
          .map((g) => g.choices.find((c) => c.isAvailable)?.id)
          .filter((x): x is string => !!x),
      );
      setQty(1);
      setNote("");
      setShowErrors(false);
    }
  }

  const validation = useMemo(() => (item ? validateOptions(item.optionGroups, picked) : null), [item, picked]);
  const unitPrice = item ? item.price + (validation?.ok ? validation.extra : 0) : 0;

  if (!item) return null;

  const toggle = (groupId: string, choiceId: string, single: boolean) => {
    const group = item.optionGroups.find((g) => g.id === groupId)!;
    const ids = group.choices.map((c) => c.id);
    setPicked((prev) => {
      if (single) return [...prev.filter((p) => !ids.includes(p)), choiceId];
      if (prev.includes(choiceId)) return prev.filter((p) => p !== choiceId);
      const inGroup = prev.filter((p) => ids.includes(p)).length;
      if (inGroup >= groupBounds(group).max) {
        toast.message(`Maksimal ${groupBounds(group).max} pilihan untuk ${group.name.toLowerCase()}.`);
        return prev;
      }
      return [...prev, choiceId];
    });
  };

  const add = () => {
    if (!validation?.ok) {
      setShowErrors(true);
      return;
    }
    cart.add({
      itemId: item.id,
      choiceIds: validation.selected.map((s) => s.choiceId),
      qty,
      note: note.trim(),
      name: item.name,
      optionsLabel: validation.selected.map((s) => s.choice).join(", "),
      unitPrice,
      imageUrl: item.imageUrl,
    });
    toast.success(`${item.name} masuk keranjang`);
    onClose();
  };

  return (
    <Drawer open={!!item} onOpenChange={(o) => !o && onClose()}>
      <DrawerContent className="mx-auto max-w-xl data-[vaul-drawer-direction=bottom]:max-h-[92dvh]">
        <div className="overflow-y-auto px-4 pt-3 pb-4">
          {item.imageUrl ? (
            <Image src={item.imageUrl} alt={item.name} width={640} height={400} sizes="(min-width: 640px) 576px, 100vw" className="aspect-[16/10] w-full rounded-xl object-cover" />
          ) : (
            <ItemInitials name={item.name} className="aspect-[16/7] w-full rounded-xl text-5xl" />
          )}
          <DrawerTitle className="mt-4 font-display text-2xl leading-tight font-semibold">{item.name}</DrawerTitle>
          <DrawerDescription className="mt-1 text-sm text-muted-foreground">{item.description || "Tanpa deskripsi."}</DrawerDescription>
          <Price amount={item.price} className="mt-2 block font-semibold" />

          {item.optionGroups.map((g) => {
            const { min, max } = groupBounds(g);
            const single = max === 1;
            const count = g.choices.filter((c) => picked.includes(c.id)).length;
            const missing = showErrors && count < min;
            return (
              <fieldset key={g.id} className="mt-6" aria-describedby={`hint-${g.id}`}>
                <legend className="flex w-full items-baseline justify-between gap-2">
                  <span className="font-semibold">{g.name}</span>
                  <span id={`hint-${g.id}`} className={cn("text-xs", missing ? "font-semibold text-destructive" : "text-muted-foreground")}>
                    {min > 0 ? "Wajib" : "Opsional"} · {single ? "pilih 1" : min > 0 ? `pilih ${min}-${max}` : `maks. ${max}`}
                  </span>
                </legend>
                <div className="mt-2 divide-y divide-border rounded-lg border border-border bg-card">
                  {g.choices.map((c) => {
                    const checked = picked.includes(c.id);
                    const id = `opt-${c.id}`;
                    return (
                      <label key={c.id} htmlFor={id} className={cn("flex min-h-12 items-center gap-3 px-3", !c.isAvailable && "cursor-not-allowed opacity-50")}>
                        <input
                          id={id}
                          type={single ? "radio" : "checkbox"}
                          name={`group-${g.id}`}
                          className="size-5 accent-[var(--primary)]"
                          checked={checked}
                          disabled={!c.isAvailable}
                          onChange={() => toggle(g.id, c.id, single)}
                        />
                        <span className="flex-1 text-sm">{c.name}</span>
                        <span className="text-sm text-muted-foreground">
                          {!c.isAvailable ? (
                            "Habis"
                          ) : c.extraPrice > 0 ? (
                            <>
                              +<Price amount={c.extraPrice} />
                            </>
                          ) : (
                            "Gratis"
                          )}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            );
          })}

          <div className="mt-6">
            <Label htmlFor="item-note" className="font-semibold">
              Catatan untuk dapur <span className="font-normal text-muted-foreground">(opsional)</span>
            </Label>
            <Textarea id="item-note" className="mt-2" rows={2} maxLength={140} placeholder="Contoh: sambal dipisah" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          {showErrors && validation && !validation.ok ? (
            <p role="alert" className="mt-4 text-sm font-semibold text-destructive">
              {validation.message}
            </p>
          ) : null}
        </div>
        <div className="flex items-center gap-3 border-t border-border bg-card px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <QtyStepper value={qty} onChange={setQty} label="Jumlah" />
          <Button size="lg" className="flex-1" onClick={add} disabled={!item.isAvailable}>
            {item.isAvailable ? (
              <>
                Tambah · <Price amount={unitPrice * qty} />
              </>
            ) : (
              "Sedang habis"
            )}
          </Button>
        </div>
        {!storeOpen ? <p className="bg-kunyit-soft px-4 py-2 text-center text-xs">Toko sedang tutup. Kamu bisa menyiapkan keranjang dulu.</p> : null}
      </DrawerContent>
    </Drawer>
  );
}
