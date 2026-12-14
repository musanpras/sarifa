import "server-only";
import { db } from "@/lib/db";
import { notFound } from "@/lib/errors";
import { storeState } from "@/modules/delivery/hours";

/**
 * There is one outlet today; the data model is multi-outlet. Customers are served
 * by the first outlet until an outlet picker exists (PRD: deferred to the second branch).
 */
export async function getDefaultOutlet() {
  const outlet = await db.outlet.findFirst({ orderBy: { createdAt: "asc" } });
  if (!outlet) throw notFound("Outlet belum dibuat. Jalankan seed database.");
  return outlet;
}

export type Outlet = Awaited<ReturnType<typeof getDefaultOutlet>>;

export async function getOutletStatus(now = new Date()) {
  const outlet = await getDefaultOutlet();
  return { outlet, state: storeState(outlet, now) };
}

const menuInclude = {
  optionGroups: {
    orderBy: { sortOrder: "asc" as const },
    include: { choices: { orderBy: { sortOrder: "asc" as const } } },
  },
};

export async function getMenu(outletId: string) {
  const categories = await db.category.findMany({
    where: { outletId, isActive: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: {
      items: {
        where: { isActive: true },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        include: menuInclude,
      },
    },
  });
  return categories.filter((c) => c.items.length > 0);
}

export type MenuCategory = Awaited<ReturnType<typeof getMenu>>[number];
export type MenuItemWithOptions = MenuCategory["items"][number];

/** Client-safe menu shape: no outlet price, no internal fields. */
export function toPublicMenu(categories: MenuCategory[]) {
  return categories.map((c) => ({
    id: c.id,
    name: c.name,
    items: c.items.map((i) => ({
      id: i.id,
      categoryId: i.categoryId,
      name: i.name,
      description: i.description,
      imageUrl: i.imageUrl,
      price: i.priceOnline,
      isAvailable: i.isAvailable,
      optionGroups: i.optionGroups.map((g) => ({
        id: g.id,
        name: g.name,
        required: g.required,
        minSelect: g.minSelect,
        maxSelect: g.maxSelect,
        choices: g.choices.map((ch) => ({ id: ch.id, name: ch.name, extraPrice: ch.extraPrice, isAvailable: ch.isAvailable })),
      })),
    })),
  }));
}

export type PublicMenu = ReturnType<typeof toPublicMenu>;
export type PublicMenuItem = PublicMenu[number]["items"][number];

export async function getItemsForPricing(outletId: string, itemIds: string[]) {
  return db.menuItem.findMany({ where: { outletId, id: { in: itemIds } }, include: menuInclude });
}
