import { db } from "@/lib/db";
import { json, route } from "@/lib/http";
import { getSessionUser, getVerifiedGuestPhone } from "@/modules/auth/session";
import { getDefaultOutlet } from "@/modules/catalog/catalog.service";
import { parseHours, storeState } from "@/modules/delivery/hours";
import { pickupSlots } from "@/modules/delivery/slots";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  const now = new Date();
  const outlet = await getDefaultOutlet();
  const user = await getSessionUser();
  const customer = user?.role === "CUSTOMER" ? user : null;
  const addresses = customer ? await db.address.findMany({ where: { userId: customer.id }, orderBy: { createdAt: "desc" }, take: 10 }) : [];
  const slots = pickupSlots({
    now,
    intervalMinutes: outlet.slotIntervalMinutes,
    leadMinutes: outlet.prepMinutes,
    horizonHours: 24,
    hours: parseHours(outlet.operatingHours),
  });
  return json({
    store: storeState(outlet, now),
    outlet: { lat: outlet.lat, lng: outlet.lng, radiusKm: outlet.deliveryRadiusKm, address: outlet.address, prepMinutes: outlet.prepMinutes },
    slots: slots.map((s) => s.toISOString()),
    customer: customer ? { name: customer.name, phone: customer.phone, marketingConsent: customer.marketingConsent } : null,
    verifiedPhone: customer?.phone ?? (await getVerifiedGuestPhone()),
    addresses: addresses.map((a) => ({ id: a.id, label: a.label, lat: a.lat, lng: a.lng, detail: a.detail, landmark: a.landmark })),
    isStaff: Boolean(user && user.role !== "CUSTOMER"),
  });
});
