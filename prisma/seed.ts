/**
 * Seed: the Sarifa outlet, sample menu labelled "CONTOH", one super admin and one
 * sample staff + courier account. Safe to run more than once: existing rows are kept.
 *
 *   npm run db:seed
 *
 * Temporary passwords are printed ONCE to this console and must be changed at first login.
 */
import "dotenv/config";
import { randomBytes } from "node:crypto";
import { hash } from "@node-rs/argon2";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

const ALWAYS_OPEN = Object.fromEntries(["sun", "mon", "tue", "wed", "thu", "fri", "sat"].map((d) => [d, { open: "00:00", close: "24:00", closed: false }]));

function tempPassword() {
  return randomBytes(9).toString("base64url").replace(/[-_]/g, "x");
}

function parseCoords(v: string | undefined): { lat: number; lng: number; placeholder: boolean } {
  const m = v?.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
  if (m) return { lat: Number(m[1]), lng: Number(m[2]), placeholder: false };
  // Placeholder: Pekanbaru city centre. The real outlet pin must be set in /admin/pengaturan.
  return { lat: 0.5071, lng: 101.4478, placeholder: true };
}

type SeedItem = {
  name: string;
  description: string;
  priceOutlet: number;
  priceOnline: number;
  groups?: { name: string; required: boolean; minSelect: number; maxSelect: number; choices: [string, number][] }[];
};

const MENU: { category: string; items: SeedItem[] }[] = [
  {
    category: "Makanan",
    items: [
      {
        name: "Nasi Goreng Kampung (CONTOH)",
        description: "CONTOH. Nasi goreng bumbu kampung dengan telur mata sapi dan kerupuk.",
        priceOutlet: 22000,
        priceOnline: 23000,
        groups: [
          {
            name: "Level pedas",
            required: true,
            minSelect: 1,
            maxSelect: 1,
            choices: [
              ["Tidak pedas", 0],
              ["Sedang", 0],
              ["Pedas", 0],
            ],
          },
          {
            name: "Tambahan",
            required: false,
            minSelect: 0,
            maxSelect: 3,
            choices: [
              ["Telur dadar", 4000],
              ["Ayam suwir", 6000],
              ["Kerupuk ekstra", 2000],
            ],
          },
        ],
      },
      {
        name: "Mie Goreng Aceh (CONTOH)",
        description: "CONTOH. Mie tebal dengan bumbu kari, irisan sayur dan daging.",
        priceOutlet: 24000,
        priceOnline: 25000,
        groups: [
          {
            name: "Pilihan isi",
            required: true,
            minSelect: 1,
            maxSelect: 1,
            choices: [
              ["Daging sapi", 0],
              ["Ayam", 0],
              ["Udang", 5000],
            ],
          },
        ],
      },
      {
        name: "Ayam Penyet Sambal Ijo (CONTOH)",
        description: "CONTOH. Ayam goreng penyet dengan sambal hijau, lalapan dan nasi putih.",
        priceOutlet: 27000,
        priceOnline: 28000,
      },
      {
        name: "Roti Canai Kari (CONTOH)",
        description: "CONTOH. Roti canai hangat dengan kuah kari kambing.",
        priceOutlet: 18000,
        priceOnline: 19000,
      },
    ],
  },
  {
    category: "Minuman",
    items: [
      {
        name: "Teh Tarik (CONTOH)",
        description: "CONTOH. Teh susu ditarik sampai berbusa.",
        priceOutlet: 10000,
        priceOnline: 11000,
        groups: [
          {
            name: "Penyajian",
            required: true,
            minSelect: 1,
            maxSelect: 1,
            choices: [
              ["Panas", 0],
              ["Dingin", 2000],
            ],
          },
          {
            name: "Gula",
            required: true,
            minSelect: 1,
            maxSelect: 1,
            choices: [
              ["Normal", 0],
              ["Kurang manis", 0],
              ["Tanpa gula", 0],
            ],
          },
        ],
      },
      {
        name: "Kopi Susu Gula Aren (CONTOH)",
        description: "CONTOH. Espresso, susu segar dan gula aren.",
        priceOutlet: 18000,
        priceOnline: 18000,
        groups: [
          {
            name: "Ukuran",
            required: true,
            minSelect: 1,
            maxSelect: 1,
            choices: [
              ["Reguler", 0],
              ["Besar", 5000],
            ],
          },
          {
            name: "Es",
            required: true,
            minSelect: 1,
            maxSelect: 1,
            choices: [
              ["Normal", 0],
              ["Sedikit", 0],
            ],
          },
          {
            name: "Topping",
            required: false,
            minSelect: 0,
            maxSelect: 2,
            choices: [
              ["Extra shot", 5000],
              ["Cincau", 3000],
            ],
          },
        ],
      },
      {
        name: "Es Jeruk Peras (CONTOH)",
        description: "CONTOH. Jeruk peras segar dengan es batu.",
        priceOutlet: 12000,
        priceOnline: 12000,
      },
    ],
  },
  {
    category: "Camilan",
    items: [
      {
        name: "Pisang Goreng Keju (CONTOH)",
        description: "CONTOH. Pisang goreng renyah dengan parutan keju dan susu kental manis.",
        priceOutlet: 15000,
        priceOnline: 16000,
      },
      {
        name: "Roti Bakar Cokelat (CONTOH)",
        description: "CONTOH. Roti bakar tebal dengan selai cokelat.",
        priceOutlet: 14000,
        priceOnline: 15000,
        groups: [
          {
            name: "Tambahan",
            required: false,
            minSelect: 0,
            maxSelect: 2,
            choices: [
              ["Keju", 4000],
              ["Kacang", 2000],
            ],
          },
        ],
      },
      {
        name: "Tahu Bakso Goreng (CONTOH)",
        description: "CONTOH. Isi 5, dengan saus sambal.",
        priceOutlet: 13000,
        priceOnline: 13000,
      },
    ],
  },
];

async function main() {
  const coords = parseCoords(process.env.SEED_OUTLET_COORDS);
  let outlet = await db.outlet.findFirst({ orderBy: { createdAt: "asc" } });
  if (!outlet) {
    outlet = await db.outlet.create({
      data: {
        name: "Sarifa Pelita",
        slug: "sarifa-pelita",
        address: "Jl. Pelita, Komplek Wanagriya Blok H No. 4, Pekanbaru, Riau",
        lat: coords.lat,
        lng: coords.lng,
        operatingHours: ALWAYS_OPEN,
        deliveryRadiusKm: 15,
        deliveryFeePerKm: 0,
        minOrderDelivery: 0,
        paymentSettings: { payAtPlace: { pickup: true, delivery: true }, online: { QRIS_EWALLET: true, VA: true } },
      },
    });
    console.log(`Outlet dibuat: ${outlet.name}`);
    if (coords.placeholder) console.log("PERHATIAN: koordinat outlet masih placeholder (pusat Kota Pekanbaru). Atur pin outlet di /admin/pengaturan.");
  } else {
    console.log(`Outlet sudah ada: ${outlet.name} (dilewati)`);
  }

  const existingItems = await db.menuItem.count({ where: { outletId: outlet.id } });
  if (existingItems === 0) {
    for (const [ci, cat] of MENU.entries()) {
      const category = await db.category.create({ data: { outletId: outlet.id, name: cat.category, sortOrder: ci } });
      for (const [ii, item] of cat.items.entries()) {
        await db.menuItem.create({
          data: {
            outletId: outlet.id,
            categoryId: category.id,
            name: item.name,
            description: item.description,
            priceOutlet: item.priceOutlet,
            priceOnline: item.priceOnline,
            sortOrder: ii,
            optionGroups: {
              create: (item.groups ?? []).map((g, gi) => ({
                name: g.name,
                required: g.required,
                minSelect: g.minSelect,
                maxSelect: g.maxSelect,
                sortOrder: gi,
                choices: { create: g.choices.map(([name, extraPrice], ki) => ({ name, extraPrice, sortOrder: ki })) },
              })),
            },
          },
        });
      }
    }
    console.log(`Menu CONTOH dibuat: ${MENU.length} kategori, ${MENU.reduce((s, c) => s + c.items.length, 0)} menu`);
  } else {
    console.log("Menu sudah ada (dilewati)");
  }

  const printed: string[] = [];
  const adminEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  if (!adminEmail) throw new Error("SEED_ADMIN_EMAIL belum diatur");
  const accounts = [
    { key: { email: adminEmail }, name: process.env.SEED_ADMIN_NAME || "Pemilik Sarifa", email: adminEmail, username: null, role: "SUPER_ADMIN" as const, outletId: null },
    { key: { username: "staf.contoh" }, name: "Staf Contoh", email: null, username: "staf.contoh", role: "STAFF" as const, outletId: outlet.id },
    { key: { username: "kurir.contoh" }, name: "Kurir Contoh", email: null, username: "kurir.contoh", role: "COURIER" as const, outletId: outlet.id },
  ];
  for (const a of accounts) {
    const found = await db.user.findFirst({ where: a.key });
    if (found) {
      console.log(`Akun ${a.email ?? a.username} sudah ada (dilewati)`);
      continue;
    }
    const password = tempPassword();
    await db.user.create({
      data: {
        name: a.name,
        email: a.email,
        username: a.username,
        role: a.role,
        outletId: a.outletId,
        passwordHash: await hash(password, { memoryCost: 19456, timeCost: 2, parallelism: 1 }),
        mustChangePassword: true,
      },
    });
    printed.push(`  ${a.role.padEnd(12)} ${a.email ?? a.username}  password sementara: ${password}`);
  }
  if (printed.length) {
    console.log("\nAkun baru (password hanya ditampilkan sekali, wajib diganti saat login pertama):");
    console.log(printed.join("\n"));
    console.log("");
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
