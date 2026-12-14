import type { Metadata } from "next";
import Link from "next/link";
import { VoucherForm } from "@/components/admin/voucher-form";
import { PageHeader } from "@/components/admin/ui";
import { db } from "@/lib/db";
import { saveVoucher } from "@/modules/admin/voucher.actions";
import { requirePanel } from "@/modules/auth/guards";

export const metadata: Metadata = { title: "Buat voucher" };

export default async function NewVoucher() {
  await requirePanel(["SUPER_ADMIN"], "/admin/voucher/baru");
  const [categories, items] = await Promise.all([
    db.category.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
    db.menuItem.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  return (
    <div>
      <Link href="/admin/voucher" className="inline-flex min-h-11 items-center text-sm font-semibold text-muted-foreground hover:text-foreground">
        ← Voucher
      </Link>
      <PageHeader title="Buat voucher" />
      <VoucherForm action={saveVoucher.bind(null, null)} categories={categories} items={items} />
    </div>
  );
}
