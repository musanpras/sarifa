import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader, Pill, Table } from "@/components/admin/ui";
import { Price } from "@/components/site/bits";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { formatRupiah } from "@/lib/money";
import { formatDateTime } from "@/lib/time";
import { requirePanel } from "@/modules/auth/guards";

export const metadata: Metadata = { title: "Voucher" };
export const dynamic = "force-dynamic";

export default async function Vouchers() {
  await requirePanel(["SUPER_ADMIN"], "/admin/voucher");
  const [vouchers, usage] = await Promise.all([
    db.voucher.findMany({ orderBy: [{ isActive: "desc" }, { endsAt: "desc" }] }),
    db.voucherRedemption.groupBy({ by: ["voucherId"], where: { status: "APPLIED" }, _count: true, _sum: { amount: true } }),
  ]);
  const now = new Date();
  return (
    <div>
      <PageHeader title="Voucher" description="Hanya super admin yang bisa membuat dan mengubah voucher.">
        <Button asChild>
          <Link href="/admin/voucher/baru">Buat voucher</Link>
        </Button>
      </PageHeader>
      <Table>
        <thead>
          <tr>
            <th>Kode</th>
            <th>Potongan</th>
            <th>Periode</th>
            <th>Terpakai</th>
            <th className="text-right">Biaya</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {vouchers.length === 0 ? (
            <tr>
              <td colSpan={6} className="py-10 text-center text-muted-foreground">
                Belum ada voucher.
              </td>
            </tr>
          ) : (
            vouchers.map((v) => {
              const u = usage.find((x) => x.voucherId === v.id);
              const state = !v.isActive ? <Pill>Nonaktif</Pill> : now < v.startsAt ? <Pill tone="warn">Terjadwal</Pill> : now > v.endsAt ? <Pill>Berakhir</Pill> : <Pill tone="ok">Berjalan</Pill>;
              return (
                <tr key={v.id} className="hover:bg-muted/50">
                  <td>
                    <Link href={`/admin/voucher/${v.id}`} className="inline-flex min-h-11 items-center gap-2 font-mono font-semibold text-primary underline-offset-2 hover:underline">
                      {v.code}
                    </Link>
                    {v.appOnly ? (
                      <span className="ml-2">
                        <Pill tone="ink">Khusus app</Pill>
                      </span>
                    ) : null}
                  </td>
                  <td>{v.type === "PERCENT" ? `${v.value}%${v.maxDiscount ? `, maks ${formatRupiah(v.maxDiscount)}` : ""}` : formatRupiah(v.value)}</td>
                  <td className="whitespace-nowrap text-muted-foreground">
                    {formatDateTime(v.startsAt)} sampai {formatDateTime(v.endsAt)}
                  </td>
                  <td className="tabular">
                    {u?._count ?? 0}
                    {v.totalQuota ? ` / ${v.totalQuota}` : ""}
                  </td>
                  <td className="text-right">
                    <Price amount={u?._sum.amount ?? 0} />
                  </td>
                  <td>{state}</td>
                </tr>
              );
            })
          )}
        </tbody>
      </Table>
    </div>
  );
}
