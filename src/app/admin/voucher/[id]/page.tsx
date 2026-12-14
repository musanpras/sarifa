import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { VoucherForm } from "@/components/admin/voucher-form";
import { PageHeader } from "@/components/admin/ui";
import { db } from "@/lib/db";
import { saveVoucher } from "@/modules/admin/voucher.actions";
import { requirePanel } from "@/modules/auth/guards";

export const metadata: Metadata = { title: "Ubah voucher" };
export const dynamic = "force-dynamic";

export default async function EditVoucher({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requirePanel(["SUPER_ADMIN"], `/admin/voucher/${id}`);
  const [voucher, categories, items] = await Promise.all([
    db.voucher.findUnique({ where: { id } }),
    db.category.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" }, select: { id: true, name: true } }),
    db.menuItem.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  if (!voucher) notFound();
  return (
    <div>
      <Link href="/admin/voucher" className="inline-flex min-h-11 items-center text-sm font-semibold text-muted-foreground hover:text-foreground">
        ← Voucher
      </Link>
      <PageHeader title={voucher.code} description={voucher.description || undefined} />
      <VoucherForm action={saveVoucher.bind(null, voucher.id)} voucher={voucher} categories={categories} items={items} />
    </div>
  );
}
