/** Variant / add-on selection rules (FR-06), pure. */
export type OptionGroupLike = {
  id: string;
  name: string;
  required: boolean;
  minSelect: number;
  maxSelect: number;
  choices: { id: string; name: string; extraPrice: number; isAvailable: boolean }[];
};

export type SelectedOption = { groupId: string; group: string; choiceId: string; choice: string; extraPrice: number };

export type OptionValidation = { ok: true; selected: SelectedOption[]; extra: number } | { ok: false; message: string; code: "UNKNOWN_CHOICE" | "CHOICE_UNAVAILABLE" | "TOO_FEW" | "TOO_MANY" };

/** Effective bounds: a required group needs at least one choice even if minSelect is 0. */
export function groupBounds(g: Pick<OptionGroupLike, "required" | "minSelect" | "maxSelect">) {
  const min = g.required ? Math.max(1, g.minSelect) : Math.max(0, g.minSelect);
  const max = Math.max(min, g.maxSelect);
  return { min, max };
}

export function validateOptions(groups: OptionGroupLike[], choiceIds: string[]): OptionValidation {
  const unique = [...new Set(choiceIds)];
  const byChoice = new Map<string, { group: OptionGroupLike; choice: OptionGroupLike["choices"][number] }>();
  for (const g of groups) for (const c of g.choices) byChoice.set(c.id, { group: g, choice: c });

  for (const id of unique) {
    const hit = byChoice.get(id);
    if (!hit) return { ok: false, code: "UNKNOWN_CHOICE", message: "Pilihan menu sudah berubah. Pilih ulang varian." };
    if (!hit.choice.isAvailable) return { ok: false, code: "CHOICE_UNAVAILABLE", message: `Pilihan "${hit.choice.name}" sedang habis.` };
  }

  const selected: SelectedOption[] = [];
  for (const g of groups) {
    const picked = g.choices.filter((c) => unique.includes(c.id));
    const { min, max } = groupBounds(g);
    if (picked.length < min) {
      return { ok: false, code: "TOO_FEW", message: min === 1 ? `Pilih ${g.name.toLowerCase()} dulu.` : `Pilih minimal ${min} untuk ${g.name.toLowerCase()}.` };
    }
    if (picked.length > max) return { ok: false, code: "TOO_MANY", message: `Maksimal ${max} pilihan untuk ${g.name.toLowerCase()}.` };
    for (const c of picked) selected.push({ groupId: g.id, group: g.name, choiceId: c.id, choice: c.name, extraPrice: c.extraPrice });
  }
  return { ok: true, selected, extra: selected.reduce((s, o) => s + o.extraPrice, 0) };
}
