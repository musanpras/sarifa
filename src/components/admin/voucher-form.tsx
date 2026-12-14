import { ActionForm, Field, SubmitButton } from "@/components/admin/action-form";
import { Check, Panel, Select } from "@/components/admin/ui";
import { Input } from "@/components/ui/input";
import { toWibLocal } from "@/lib/time";
import type { FormState } from "@/modules/admin/action-utils";

type V = {
  code: string;
  description: string;
  appOnly: boolean;
  type: "PERCENT" | "FIXED";
  value: number;
  maxDiscount: number | null;
  minSubtotal: number;
  startsAt: Date;
  endsAt: Date;
  totalQuota: number | null;
  perUserQuota: number | null;
  orderTypes: string[];
  categoryIds: string[];
  itemIds: string[];
  dailyBudget: number | null;
  monthlyBudget: number | null;
  allowPayAtPlace: boolean;
  isActive: boolean;
};

const opt = (n: number | null | undefined) => (n == null ? "" : String(n));

export function VoucherForm({
  action,
  voucher: v,
  categories,
  items,
}: {
  action: (s: FormState, f: FormData) => Promise<FormState>;
  voucher?: V;
  categories: { id: string; name: string }[];
  items: { id: string; name: string }[];
}) {
  const now = new Date();
  return (
    <ActionForm action={action} className="grid gap-4 xl:grid-cols-2">
      <div className="space-y-4">
        <Panel title="Voucher">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Kode" name="code" hint="Huruf besar otomatis. Contoh: HEMAT10">
              <Input id="code" name="code" defaultValue={v?.code} maxLength={24} className="font-mono uppercase" autoCapitalize="characters" />
            </Field>
            <Field label="Keterangan" name="description" hint="Tampil ke pelanggan.">
              <Input id="description" name="description" defaultValue={v?.description} maxLength={200} />
            </Field>
            <Field label="Jenis potongan" name="type">
              <Select id="type" name="type" defaultValue={v?.type ?? "PERCENT"}>
                <option value="PERCENT">Persen (%)</option>
                <option value="FIXED">Nominal (Rp)</option>
              </Select>
            </Field>
            <Field label="Nilai" name="value" hint="Angka persen atau rupiah sesuai jenis.">
              <Input id="value" name="value" inputMode="numeric" defaultValue={opt(v?.value)} />
            </Field>
            <Field label="Potongan maksimal (Rp)" name="maxDiscount" hint="Untuk jenis persen. Kosongkan bila tanpa batas.">
              <Input id="maxDiscount" name="maxDiscount" inputMode="numeric" defaultValue={opt(v?.maxDiscount)} />
            </Field>
            <Field label="Minimal belanja (Rp)" name="minSubtotal">
              <Input id="minSubtotal" name="minSubtotal" inputMode="numeric" defaultValue={String(v?.minSubtotal ?? 0)} />
            </Field>
            <Field label="Mulai (WIB)" name="startsAt">
              <Input id="startsAt" name="startsAt" type="datetime-local" defaultValue={toWibLocal(v?.startsAt ?? now)} />
            </Field>
            <Field label="Berakhir (WIB)" name="endsAt">
              <Input id="endsAt" name="endsAt" type="datetime-local" defaultValue={toWibLocal(v?.endsAt ?? new Date(now.getTime() + 30 * 86400_000))} />
            </Field>
          </div>
          <div className="mt-4 border-t border-border pt-3">
            <Check name="isActive" defaultChecked={v?.isActive ?? true} label="Aktif" />
            <Check name="appOnly" defaultChecked={v?.appOnly ?? false} label="Khusus aplikasi" hint="Website menolak kode ini dengan pesan bahwa aplikasinya segera hadir." />
            <Check name="allowPayAtPlace" defaultChecked={v?.allowPayAtPlace ?? true} label="Boleh dengan bayar di tempat" hint="Matikan untuk mengurangi penyalahgunaan promo pada pesanan tunai." />
          </div>
        </Panel>

        <Panel title="Kuota dan anggaran" description="Kosongkan bila tanpa batas.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Kuota total" name="totalQuota">
              <Input id="totalQuota" name="totalQuota" inputMode="numeric" defaultValue={opt(v?.totalQuota)} />
            </Field>
            <Field label="Kuota per pelanggan" name="perUserQuota" hint="Dihitung per nomor WhatsApp.">
              <Input id="perUserQuota" name="perUserQuota" inputMode="numeric" defaultValue={opt(v?.perUserQuota)} />
            </Field>
            <Field label="Anggaran harian (Rp)" name="dailyBudget">
              <Input id="dailyBudget" name="dailyBudget" inputMode="numeric" defaultValue={opt(v?.dailyBudget)} />
            </Field>
            <Field label="Anggaran bulanan (Rp)" name="monthlyBudget">
              <Input id="monthlyBudget" name="monthlyBudget" inputMode="numeric" defaultValue={opt(v?.monthlyBudget)} />
            </Field>
          </div>
        </Panel>
      </div>

      <div className="space-y-4">
        <Panel title="Berlaku untuk" description="Tidak ada yang dicentang berarti berlaku untuk semua.">
          <fieldset>
            <legend className="text-sm font-semibold">Jenis pesanan</legend>
            <div className="flex gap-6">
              <Check name="orderTypes" value="PICKUP" defaultChecked={v?.orderTypes.includes("PICKUP")} label="Pickup" />
              <Check name="orderTypes" value="DELIVERY" defaultChecked={v?.orderTypes.includes("DELIVERY")} label="Delivery" />
            </div>
          </fieldset>
          {categories.length ? (
            <fieldset className="mt-4">
              <legend className="text-sm font-semibold">Kategori</legend>
              <div className="grid sm:grid-cols-2">
                {categories.map((c) => (
                  <Check key={c.id} name="categoryIds" value={c.id} defaultChecked={v?.categoryIds.includes(c.id)} label={c.name} />
                ))}
              </div>
            </fieldset>
          ) : null}
          {items.length ? (
            <fieldset className="mt-4">
              <legend className="text-sm font-semibold">Menu tertentu</legend>
              <div className="grid max-h-80 overflow-y-auto rounded-lg border border-border px-3 sm:grid-cols-2">
                {items.map((i) => (
                  <Check key={i.id} name="itemIds" value={i.id} defaultChecked={v?.itemIds.includes(i.id)} label={i.name} />
                ))}
              </div>
            </fieldset>
          ) : null}
        </Panel>
        <SubmitButton size="lg" className="w-full">
          {v ? "Simpan voucher" : "Buat voucher"}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
