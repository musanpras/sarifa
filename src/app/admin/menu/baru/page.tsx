import type { Metadata } from "next";
import Link from "next/link";
import { ItemForm } from "@/components/admin/item-form";
import { PageHeader } from "@/components/admin/ui";
import { db } from "@/lib/db";
import { adminOutletId } from "@/modules/admin/action-utils";
import { saveItem } from "@/modules/admin/menu.actions";
import { requirePanel } from "@/modules/auth/guards";
import { ADMIN_ROLES } from "@/modules/auth/permissions";

export const metadata: Metadata = { title: "Tambah menu" };

export default async function NewItem() {
  const user = await requirePanel(ADMIN_ROLES, "/admin/menu/baru");
  const categories = await db.category.findMany({ where: { outletId: await adminOutletId(user) }, orderBy: { sortOrder: "asc" }, select: { id: true, name: true } });
  return (
    <div>
      <Link href="/admin/menu" className="inline-flex min-h-11 items-center text-sm font-semibold text-muted-foreground hover:text-foreground">
        ← Menu
      </Link>
      <PageHeader title="Tambah menu" description="Varian dan topping ditambahkan setelah menu disimpan." />
      <ItemForm action={saveItem.bind(null, null)} categories={categories} />
    </div>
  );
}
