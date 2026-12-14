"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requirePermission } from "@/modules/auth/guards";
import { DAY_KEYS } from "@/lib/time";
import type { OperatingHours } from "@/modules/delivery/hours";
import type { PaymentSettings } from "@/modules/catalog/outlet-settings";
import { adminOutletId, f, formToObject, handle, type FormState } from "./action-utils";
import { audit, diff } from "./audit";
import { storeImage } from "./upload";

const time = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$|^24:00$/, "Format jam HH:MM, contoh 08:00 atau 24:00.");

const schema = z.object({
  name: f.required("Nama outlet", 80),
  address: f.required("Alamat", 300),
  lat: f.number("Latitude", -90, 90),
  lng: f.number("Longitude", -180, 180),
  deliveryRadiusKm: f.number("Radius", 0.5, 50),
  deliveryFeePerKm: f.rupiah("Ongkir per km"),
  minOrderDelivery: f.rupiah("Minimal belanja delivery"),
  deliverySubsidyMax: f.rupiah("Subsidi ongkir"),
  taxPercent: f.number("Pajak", 0, 25),
  serviceFee: f.rupiah("Biaya layanan"),
  paymentTimeoutMinutes: f.int("Batas bayar QRIS", 5, 60),
  vaTimeoutMinutes: f.int("Batas bayar VA", 15, 1440),
  acceptTimeoutMinutes: f.int("Batas terima", 1, 30),
  pickupExpiryMinutes: f.int("Batas ambil", 15, 720),
  slotIntervalMinutes: f.int("Jarak slot", 5, 120),
  prepMinutes: f.int("Waktu siap", 5, 180),
  payAtPlacePickup: f.checkbox(),
  payAtPlaceDelivery: f.checkbox(),
  onlineQris: f.checkbox(),
  onlineVa: f.checkbox(),
  removePhoto: f.checkbox(),
});

export async function saveOutletSettings(_: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    const user = await requirePermission("outlet.settings");
    const raw = formToObject(form);
    const { payAtPlacePickup, payAtPlaceDelivery, onlineQris, onlineVa, removePhoto, ...input } = schema.parse(raw);

    const hours = {} as OperatingHours;
    const hourErrors: Record<string, string> = {};
    for (const d of DAY_KEYS) {
      const closed = raw[`${d}_closed`] === "on";
      const open = time.safeParse(raw[`${d}_open`] ?? "");
      const close = time.safeParse(raw[`${d}_close`] ?? "");
      if (!closed && !open.success) hourErrors[`${d}_open`] = open.error.issues[0].message;
      if (!closed && !close.success) hourErrors[`${d}_close`] = close.error.issues[0].message;
      hours[d] = { open: open.success ? open.data : "00:00", close: close.success ? close.data : "24:00", closed };
    }
    if (Object.keys(hourErrors).length) return { ok: false, message: "Periksa jam buka.", errors: hourErrors };
    if (!payAtPlacePickup && !onlineQris && !onlineVa) return { ok: false, message: "Aktifkan minimal satu metode bayar untuk pickup." };

    const paymentSettings: PaymentSettings = { payAtPlace: { pickup: payAtPlacePickup, delivery: payAtPlaceDelivery }, online: { QRIS_EWALLET: onlineQris, VA: onlineVa } };
    const outletId = await adminOutletId(user);
    const before = await db.outlet.findUniqueOrThrow({ where: { id: outletId } });

    const photo = form.get("photo");
    let photoUrl: string | null | undefined;
    if (photo instanceof File && photo.size > 0) photoUrl = await storeImage(photo, "outlet");
    else if (removePhoto) photoUrl = null;

    const data = { ...input, operatingHours: hours, paymentSettings, ...(photoUrl !== undefined ? { photoUrl } : {}) };
    await db.outlet.update({ where: { id: outletId }, data });
    const d = diff(before as unknown as Record<string, unknown>, data);
    if (d.changed) await audit({ actorId: user.id, action: "outlet.settings", entity: "Outlet", entityId: outletId, before: d.before, after: d.after });
    revalidatePath("/admin/pengaturan");
    revalidatePath("/", "layout");
    return { ok: true, message: "Pengaturan disimpan." };
  });
}
