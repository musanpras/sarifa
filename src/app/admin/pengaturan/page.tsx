import type { Metadata } from "next";
import Image from "next/image";
import { ActionForm, Field, SubmitButton } from "@/components/admin/action-form";
import { LocationField } from "@/components/admin/location-field";
import { Check, PageHeader, Panel } from "@/components/admin/ui";
import { Notice } from "@/components/site/bits";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { db } from "@/lib/db";
import { DAY_KEYS } from "@/lib/time";
import { adminOutletId } from "@/modules/admin/action-utils";
import { saveOutletSettings } from "@/modules/admin/settings.actions";
import { requirePanel } from "@/modules/auth/guards";
import { ADMIN_ROLES } from "@/modules/auth/permissions";
import { parsePaymentSettings, PLACEHOLDER_COORDS } from "@/modules/catalog/outlet-settings";
import { DAY_LABEL, parseHours } from "@/modules/delivery/hours";
import { isMidtransConfigured } from "@/modules/payment/midtrans";

export const metadata: Metadata = { title: "Pengaturan outlet" };

const WEEK = [...DAY_KEYS.slice(1), DAY_KEYS[0]]; // Senin first
export const dynamic = "force-dynamic";

export default async function Settings() {
  const user = await requirePanel(ADMIN_ROLES, "/admin/pengaturan");
  const o = await db.outlet.findUniqueOrThrow({ where: { id: await adminOutletId(user) } });
  const hours = parseHours(o.operatingHours);
  const pay = parsePaymentSettings(o.paymentSettings);
  const placeholder = o.lat === PLACEHOLDER_COORDS.lat && o.lng === PLACEHOLDER_COORDS.lng;
  const num = (n: number) => String(n);

  return (
    <div>
      <PageHeader title="Pengaturan outlet" description="Perubahan langsung berlaku untuk pesanan berikutnya dan tercatat di audit." />
      <ActionForm action={saveOutletSettings} className="grid gap-4 xl:grid-cols-2">
        <div className="space-y-4">
          <Panel title="Profil">
            <div className="space-y-4">
              <Field label="Nama outlet" name="name">
                <Input id="name" name="name" defaultValue={o.name} maxLength={80} />
              </Field>
              <Field label="Alamat" name="address">
                <Textarea id="address" name="address" defaultValue={o.address} maxLength={300} rows={2} />
              </Field>
              <div>
                {o.photoUrl ? <Image src={o.photoUrl} alt={`Foto ${o.name}`} width={480} height={270} className="mb-3 aspect-video w-full max-w-sm rounded-lg object-cover" /> : null}
                <Field label={o.photoUrl ? "Ganti foto outlet" : "Foto outlet"} name="photo" hint="Tampil di beranda. Maksimal 4 MB.">
                  <input
                    id="photo"
                    name="photo"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                    className="block w-full text-sm file:mr-3 file:h-11 file:rounded-lg file:border file:border-input file:bg-card file:px-3 file:text-sm file:font-semibold"
                  />
                </Field>
                {o.photoUrl ? <Check name="removePhoto" label="Hapus foto" /> : null}
              </div>
            </div>
          </Panel>

          <Panel title="Lokasi">
            {placeholder ? (
              <Notice tone="warn" className="mb-3">
                Titik ini masih perkiraan dari seed. Pindahkan ke lokasi outlet yang sebenarnya agar radius delivery akurat.
              </Notice>
            ) : null}
            <LocationField lat={o.lat} lng={o.lng} radiusKm={o.deliveryRadiusKm} />
          </Panel>

          <Panel title="Jam buka" description="Waktu WIB. Isi 00:00 sampai 24:00 untuk buka 24 jam. Jam tutup lebih kecil dari jam buka berarti lewat tengah malam.">
            <div className="space-y-2">
              <div aria-hidden className="grid grid-cols-[72px_1fr_1fr_84px] gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <span />
                <span>Buka</span>
                <span>Tutup</span>
                <span />
              </div>
              {WEEK.map((d) => (
                <div key={d} className="grid grid-cols-[72px_1fr_1fr_84px] items-start gap-2">
                  <span className="pt-3 text-sm font-semibold">{DAY_LABEL[d]}</span>
                  <Field label={`${DAY_LABEL[d]} buka`} name={`${d}_open`} hideLabel>
                    <Input id={`${d}_open`} name={`${d}_open`} defaultValue={hours[d].open} inputMode="numeric" placeholder="08:00" />
                  </Field>
                  <Field label={`${DAY_LABEL[d]} tutup`} name={`${d}_close`} hideLabel>
                    <Input id={`${d}_close`} name={`${d}_close`} defaultValue={hours[d].close} inputMode="numeric" placeholder="22:00" />
                  </Field>
                  <Check name={`${d}_closed`} defaultChecked={hours[d].closed} label="Libur" aria-label={`${DAY_LABEL[d]} libur`} />
                </div>
              ))}
            </div>
          </Panel>
        </div>

        <div className="space-y-4">
          <Panel title="Delivery">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Radius maksimal (km)" name="deliveryRadiusKm">
                <Input id="deliveryRadiusKm" name="deliveryRadiusKm" inputMode="decimal" defaultValue={num(o.deliveryRadiusKm)} />
              </Field>
              <Field label="Ongkir per km (Rp)" name="deliveryFeePerKm" hint="0 berarti gratis ongkir.">
                <Input id="deliveryFeePerKm" name="deliveryFeePerKm" inputMode="numeric" defaultValue={num(o.deliveryFeePerKm)} />
              </Field>
              <Field label="Minimal belanja delivery (Rp)" name="minOrderDelivery">
                <Input id="minOrderDelivery" name="minOrderDelivery" inputMode="numeric" defaultValue={num(o.minOrderDelivery)} />
              </Field>
              <Field label="Subsidi ongkir maksimal (Rp)" name="deliverySubsidyMax" hint="Khusus aplikasi. Pesanan website tidak mendapat subsidi.">
                <Input id="deliverySubsidyMax" name="deliverySubsidyMax" inputMode="numeric" defaultValue={num(o.deliverySubsidyMax)} />
              </Field>
            </div>
          </Panel>

          <Panel title="Pajak dan biaya">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Pajak (%)" name="taxPercent" hint="Dihitung dari subtotal setelah diskon.">
                <Input id="taxPercent" name="taxPercent" inputMode="decimal" defaultValue={num(o.taxPercent)} />
              </Field>
              <Field label="Biaya layanan per pesanan (Rp)" name="serviceFee">
                <Input id="serviceFee" name="serviceFee" inputMode="numeric" defaultValue={num(o.serviceFee)} />
              </Field>
            </div>
          </Panel>

          <Panel title="Metode pembayaran">
            {!isMidtransConfigured() ? (
              <Notice tone="warn" className="mb-3">
                Kunci Midtrans belum dipasang, jadi pembayaran online tidak tampil ke pelanggan walau dicentang.
              </Notice>
            ) : null}
            <Check name="onlineQris" defaultChecked={pay.online.QRIS_EWALLET} label="QRIS dan e-wallet (Midtrans)" />
            <Check name="onlineVa" defaultChecked={pay.online.VA} label="Virtual account bank (Midtrans)" />
            <Check name="payAtPlacePickup" defaultChecked={pay.payAtPlace.pickup} label="Bayar di kasir untuk pickup" />
            <Check name="payAtPlaceDelivery" defaultChecked={pay.payAtPlace.delivery} label="Tunai ke kurir untuk delivery" />
          </Panel>

          <Panel title="Batas waktu">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Batas bayar QRIS / e-wallet (menit)" name="paymentTimeoutMinutes">
                <Input id="paymentTimeoutMinutes" name="paymentTimeoutMinutes" inputMode="numeric" defaultValue={num(o.paymentTimeoutMinutes)} />
              </Field>
              <Field label="Batas bayar VA (menit)" name="vaTimeoutMinutes">
                <Input id="vaTimeoutMinutes" name="vaTimeoutMinutes" inputMode="numeric" defaultValue={num(o.vaTimeoutMinutes)} />
              </Field>
              <Field label="Batas outlet menerima (menit)" name="acceptTimeoutMinutes" hint="Lewat batas, pesanan batal otomatis.">
                <Input id="acceptTimeoutMinutes" name="acceptTimeoutMinutes" inputMode="numeric" defaultValue={num(o.acceptTimeoutMinutes)} />
              </Field>
              <Field label="Batas ambil pickup (menit)" name="pickupExpiryMinutes" hint="Dihitung sejak pesanan siap.">
                <Input id="pickupExpiryMinutes" name="pickupExpiryMinutes" inputMode="numeric" defaultValue={num(o.pickupExpiryMinutes)} />
              </Field>
              <Field label="Jarak slot jadwal (menit)" name="slotIntervalMinutes">
                <Input id="slotIntervalMinutes" name="slotIntervalMinutes" inputMode="numeric" defaultValue={num(o.slotIntervalMinutes)} />
              </Field>
              <Field label="Waktu siap rata-rata (menit)" name="prepMinutes" hint="Dipakai untuk estimasi dan slot terdekat.">
                <Input id="prepMinutes" name="prepMinutes" inputMode="numeric" defaultValue={num(o.prepMinutes)} />
              </Field>
            </div>
          </Panel>

          <SubmitButton size="lg" className="w-full">
            Simpan pengaturan
          </SubmitButton>
        </div>
      </ActionForm>
    </div>
  );
}
