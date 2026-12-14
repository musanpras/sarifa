import { db } from "@/lib/db";
import { setMessagingProvider, type MessagingProvider, type OutgoingMessage } from "@/modules/messaging/provider";

export const outbox: OutgoingMessage[] = [];
const memory: MessagingProvider = {
  name: "memory",
  async send(m) {
    outbox.push(m);
  },
};

const ALWAYS_OPEN = Object.fromEntries(["sun", "mon", "tue", "wed", "thu", "fri", "sat"].map((d) => [d, { open: "00:00", close: "24:00", closed: false }]));

export async function resetDb() {
  setMessagingProvider(memory);
  outbox.length = 0;
  const tables = await db.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  await db.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} CASCADE`);
}

export async function seedBasics() {
  const outlet = await db.outlet.create({
    data: {
      name: "Sarifa Test",
      slug: "test",
      address: "Pekanbaru",
      lat: 0.5071,
      lng: 101.4478,
      operatingHours: ALWAYS_OPEN,
      paymentSettings: { payAtPlace: { pickup: true, delivery: true }, online: { QRIS_EWALLET: true, VA: true } },
    },
  });
  const cat = await db.category.create({ data: { outletId: outlet.id, name: "Makanan" } });
  const nasi = await db.menuItem.create({ data: { outletId: outlet.id, categoryId: cat.id, name: "Nasi", priceOutlet: 20000, priceOnline: 25000 } });
  const staff = await db.user.create({ data: { name: "Staf", username: "staf", role: "STAFF", outletId: outlet.id } });
  const courier = await db.user.create({ data: { name: "Kurir", username: "kurir", role: "COURIER", outletId: outlet.id } });
  const admin = await db.user.create({ data: { name: "Admin", email: "a@x.id", role: "SUPER_ADMIN" } });
  return { outlet, cat, nasi, staff, courier, admin };
}

export function sessionOf(u: { id: string; name: string; role: string; outletId: string | null }) {
  return { id: u.id, name: u.name, role: u.role, phone: null, email: null, outletId: u.outletId, mustChangePassword: false, marketingConsent: false } as never;
}

let k = 0;
export const key = () => `test-idem-${Date.now()}-${++k}-xxxxxxxx`;
