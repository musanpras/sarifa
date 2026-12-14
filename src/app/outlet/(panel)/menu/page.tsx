import { StockList } from "@/components/staff/stock-list";
import { db } from "@/lib/db";
import { requirePanel } from "@/modules/auth/guards";
import { OUTLET_PANEL_ROLES } from "@/modules/auth/permissions";
import { getDefaultOutlet } from "@/modules/catalog/catalog.service";

export const dynamic = "force-dynamic";

export default async function OutletStockPage() {
  const user = await requirePanel(OUTLET_PANEL_ROLES, "/outlet/menu");
  const outletId = user.outletId ?? (await getDefaultOutlet()).id;
  const categories = await db.category.findMany({
    where: { outletId, isActive: true },
    orderBy: { sortOrder: "asc" },
    include: {
      items: {
        where: { isActive: true },
        orderBy: { sortOrder: "asc" },
        select: {
          id: true,
          name: true,
          isAvailable: true,
          optionGroups: { orderBy: { sortOrder: "asc" }, select: { id: true, name: true, choices: { orderBy: { sortOrder: "asc" }, select: { id: true, name: true, isAvailable: true } } } },
        },
      },
    },
  });
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="font-display text-3xl">Stok menu</h1>
      <p className="mt-1 text-sm text-muted-foreground">Tandai habis saat stok kosong. Pelanggan langsung melihat menu ini tidak bisa dipesan.</p>
      <StockList categories={categories} />
    </div>
  );
}
