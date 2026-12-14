import Image from "next/image";
import { ActionForm, Field, SubmitButton } from "@/components/admin/action-form";
import { Check, Panel, Select } from "@/components/admin/ui";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { FormState } from "@/modules/admin/action-utils";

type Item = {
  name: string;
  description: string;
  categoryId: string;
  priceOutlet: number;
  priceOnline: number;
  isAvailable: boolean;
  shippableByCourier: boolean;
  shelfLifeHours: number | null;
  sortOrder: number;
  imageUrl: string | null;
};

export function ItemForm({ action, item, categories }: { action: (s: FormState, f: FormData) => Promise<FormState>; item?: Item; categories: { id: string; name: string }[] }) {
  return (
    <ActionForm action={action} className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <Panel title="Detail menu">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nama menu" name="name" className="sm:col-span-2">
            <Input id="name" name="name" defaultValue={item?.name} maxLength={80} required />
          </Field>
          <Field label="Deskripsi" name="description" hint="Singkat: isi, porsi, tingkat pedas." className="sm:col-span-2">
            <Textarea id="description" name="description" defaultValue={item?.description} maxLength={400} rows={3} />
          </Field>
          <Field label="Kategori" name="categoryId">
            <Select id="categoryId" name="categoryId" defaultValue={item?.categoryId ?? categories[0]?.id}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Urutan tampil" name="sortOrder" hint="Angka kecil tampil lebih dulu.">
            <Input id="sortOrder" name="sortOrder" inputMode="numeric" defaultValue={String(item?.sortOrder ?? 0)} />
          </Field>
          <Field label="Harga online (Rp)" name="priceOnline" hint="Harga yang dibayar pelanggan di website.">
            <Input id="priceOnline" name="priceOnline" inputMode="numeric" defaultValue={item ? String(item.priceOnline) : ""} required />
          </Field>
          <Field label="Harga di outlet (Rp)" name="priceOutlet" hint="Harga kasir. Website menampilkan harga online.">
            <Input id="priceOutlet" name="priceOutlet" inputMode="numeric" defaultValue={item ? String(item.priceOutlet) : ""} required />
          </Field>
        </div>
        <div className="mt-4 border-t border-border pt-3">
          <Check name="isAvailable" defaultChecked={item?.isAvailable ?? true} label="Tersedia" hint="Matikan saat stok habis. Staf juga bisa mengubahnya dari panel outlet." />
          <Check
            name="shippableByCourier"
            defaultChecked={item?.shippableByCourier ?? false}
            label="Bisa dikirim ekspedisi"
            hint="Disiapkan untuk pengiriman luar kota nanti. Belum dipakai di website."
          />
          <Field label="Daya tahan (jam)" name="shelfLifeHours" hint="Opsional, untuk menu kemasan." className="mt-2 max-w-48">
            <Input id="shelfLifeHours" name="shelfLifeHours" inputMode="numeric" defaultValue={item?.shelfLifeHours != null ? String(item.shelfLifeHours) : ""} />
          </Field>
        </div>
      </Panel>

      <div className="space-y-4">
        <Panel title="Foto">
          {item?.imageUrl ? (
            <Image src={item.imageUrl} alt={item.name} width={320} height={200} className="mb-3 aspect-[16/10] w-full rounded-lg object-cover" />
          ) : (
            <p className="mb-3 rounded-lg border border-dashed border-input px-3 py-6 text-center text-sm text-muted-foreground">Belum ada foto. Menu tampil dengan inisial nama.</p>
          )}
          <Field label={item?.imageUrl ? "Ganti foto" : "Unggah foto"} name="photo" hint="JPG, PNG, WebP atau HEIC, maksimal 4 MB. Otomatis dikompres.">
            <input
              id="photo"
              name="photo"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif"
              className="block w-full text-sm file:mr-3 file:h-11 file:rounded-lg file:border file:border-input file:bg-card file:px-3 file:text-sm file:font-semibold"
            />
          </Field>
          {item?.imageUrl ? <Check name="removePhoto" label="Hapus foto" className="mt-2" /> : null}
        </Panel>
        <SubmitButton size="lg" className="w-full">
          {item ? "Simpan perubahan" : "Tambah menu"}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
