import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader, Select, Table } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/time";
import { requirePanel } from "@/modules/auth/guards";
import { ADMIN_ROLES, ROLE_LABEL } from "@/modules/auth/permissions";

export const metadata: Metadata = { title: "Audit" };
export const dynamic = "force-dynamic";

const ENTITIES = {
  "": "Semua",
  MenuItem: "Menu",
  Category: "Kategori",
  OptionGroup: "Grup pilihan",
  OptionChoice: "Pilihan",
  Voucher: "Voucher",
  Outlet: "Outlet",
  Order: "Pesanan",
  User: "Pengguna",
  CashSettlement: "Setoran",
  Report: "Laporan",
} as const;

function compact(v: unknown): string {
  if (v == null) return "";
  if (typeof v !== "object") return String(v);
  return Object.entries(v as Record<string, unknown>)
    .map(([k, x]) => `${k}: ${typeof x === "object" && x !== null ? JSON.stringify(x) : String(x)}`)
    .join(", ");
}

export default async function AuditLog({ searchParams }: { searchParams: Promise<{ entity?: string; page?: string }> }) {
  const user = await requirePanel(ADMIN_ROLES, "/admin/audit");
  const sp = await searchParams;
  const entity = sp.entity && sp.entity in ENTITIES ? sp.entity : "";
  const page = Math.max(1, Number(sp.page) || 1);
  const take = 100;
  // Outlet admins see entries made by people of their own outlet; super admins see everything.
  const where = {
    ...(entity ? { entity } : {}),
    ...(user.role === "SUPER_ADMIN" ? {} : { actor: { outletId: user.outletId } }),
  };
  const logs = await db.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, take: take + 1, skip: (page - 1) * take, include: { actor: { select: { name: true, role: true } } } });
  const hasMore = logs.length > take;

  return (
    <div>
      <PageHeader title="Audit" description="Perubahan harga, promo, pengaturan, refund, setoran dan akun. Tidak bisa diubah atau dihapus dari panel.">
        <form className="flex gap-2">
          <Select name="entity" defaultValue={entity} aria-label="Jenis data" className="w-44">
            {Object.entries(ENTITIES).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
          <Button type="submit" variant="ink">
            Saring
          </Button>
        </form>
      </PageHeader>
      <Table>
        <thead>
          <tr>
            <th>Waktu</th>
            <th>Oleh</th>
            <th>Aksi</th>
            <th>Sebelum</th>
            <th>Sesudah</th>
          </tr>
        </thead>
        <tbody>
          {logs.length === 0 ? (
            <tr>
              <td colSpan={5} className="py-10 text-center text-muted-foreground">
                Belum ada catatan.
              </td>
            </tr>
          ) : (
            logs.slice(0, take).map((l) => (
              <tr key={l.id} className="align-top">
                <td className="whitespace-nowrap text-muted-foreground">{formatDateTime(l.createdAt)}</td>
                <td className="whitespace-nowrap">{l.actor ? `${l.actor.name} (${ROLE_LABEL[l.actor.role]})` : "Sistem"}</td>
                <td className="whitespace-nowrap font-mono text-xs">
                  {l.action}
                  {l.entity === "Order" && l.entityId ? (
                    <Link href={`/admin/pesanan/${l.entityId}`} className="ml-1 text-primary underline">
                      buka
                    </Link>
                  ) : null}
                </td>
                <td className="max-w-xs break-words text-xs text-muted-foreground">{compact(l.before)}</td>
                <td className="max-w-xs break-words text-xs">{compact(l.after)}</td>
              </tr>
            ))
          )}
        </tbody>
      </Table>
      <nav aria-label="Halaman" className="mt-4 flex justify-between">
        {page > 1 ? (
          <Button asChild variant="outline">
            <Link href={`?${new URLSearchParams({ ...(entity ? { entity } : {}), page: String(page - 1) })}`}>Lebih baru</Link>
          </Button>
        ) : (
          <span />
        )}
        {hasMore ? (
          <Button asChild variant="outline">
            <Link href={`?${new URLSearchParams({ ...(entity ? { entity } : {}), page: String(page + 1) })}`}>Lebih lama</Link>
          </Button>
        ) : null}
      </nav>
    </div>
  );
}
