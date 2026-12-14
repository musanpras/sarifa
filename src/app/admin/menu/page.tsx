import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm, ConfirmAction, Field, SubmitButton } from "@/components/admin/action-form";
import { PageHeader, Panel, Pill, Table } from "@/components/admin/ui";
import { Price } from "@/components/site/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { db } from "@/lib/db";
import { adminOutletId } from "@/modules/admin/action-utils";
import { saveCategory, setCategoryActive } from "@/modules/admin/menu.actions";
import { requirePanel } from "@/modules/auth/guards";
import { ADMIN_ROLES } from "@/modules/auth/permissions";

export const metadata: Metadata = { title: "Menu" };
export const dynamic = "force-dynamic";

export default async function AdminMenu({ searchParams }: { searchParams: Promise<{ arsip?: string }> }) {
  const user = await requirePanel(ADMIN_ROLES, "/admin/menu");
  const { arsip } = await searchParams;
  const showArchived = arsip === "1";
  const outletId = await adminOutletId(user);
  const categories = await db.category.findMany({
    where: { outletId },
    orderBy: [{ isActive: "desc" }, { sortOrder: "asc" }],
    include: { items: { where: showArchived ? {} : { isActive: true }, orderBy: { sortOrder: "asc" }, include: { _count: { select: { optionGroups: true } } } } },
  });

  return (
    <div>
      <PageHeader title="Menu" description="Harga online tampil di website. Perubahan harga tercatat di audit.">
        <Button asChild variant="outline">
          <Link href={showArchived ? "/admin/menu" : "/admin/menu?arsip=1"}>{showArchived ? "Sembunyikan arsip" : "Tampilkan arsip"}</Link>
        </Button>
        {categories.length > 0 ? (
          <Button asChild>
            <Link href="/admin/menu/baru">Tambah menu</Link>
          </Button>
        ) : (
          <Button disabled>Tambah menu</Button>
        )}
      </PageHeader>

      <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          {categories.length === 0 ? <p className="rounded-xl border border-dashed border-input px-4 py-10 text-center text-sm text-muted-foreground">Buat kategori dulu di panel kanan.</p> : null}
          {categories.map((c) => (
            <section key={c.id}>
              <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                {c.name} {!c.isActive ? <Pill tone="warn">Disembunyikan</Pill> : null}
              </h2>
              <Table>
                <thead>
                  <tr>
                    <th>Menu</th>
                    <th className="text-right">Online</th>
                    <th className="text-right">Outlet</th>
                    <th>Pilihan</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {c.items.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="text-muted-foreground">
                        Belum ada menu di kategori ini.
                      </td>
                    </tr>
                  ) : (
                    c.items.map((i) => (
                      <tr key={i.id} className="hover:bg-muted/50">
                        <td>
                          <Link href={`/admin/menu/${i.id}`} className="inline-flex min-h-11 items-center font-semibold text-primary underline-offset-2 hover:underline">
                            {i.name}
                          </Link>
                        </td>
                        <td className="text-right">
                          <Price amount={i.priceOnline} />
                        </td>
                        <td className="text-right text-muted-foreground">
                          <Price amount={i.priceOutlet} />
                        </td>
                        <td className="text-muted-foreground">{i._count.optionGroups ? `${i._count.optionGroups} grup` : "-"}</td>
                        <td>{!i.isActive ? <Pill>Arsip</Pill> : i.isAvailable ? <Pill tone="ok">Tersedia</Pill> : <Pill tone="ink">Habis</Pill>}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </Table>
            </section>
          ))}
        </div>

        <div className="space-y-4">
          <Panel title="Tambah kategori">
            <ActionForm action={saveCategory.bind(null, null)} className="space-y-3" resetOnSuccess>
              <Field label="Nama" name="name" id="new-cat-name">
                <Input id="new-cat-name" name="name" maxLength={60} required />
              </Field>
              <Field label="Urutan" name="sortOrder" id="new-cat-sort">
                <Input id="new-cat-sort" name="sortOrder" inputMode="numeric" defaultValue={String((categories.at(-1)?.sortOrder ?? 0) + 1)} />
              </Field>
              <SubmitButton className="w-full">Tambah kategori</SubmitButton>
            </ActionForm>
          </Panel>
          {categories.length > 0 ? (
            <Panel title="Kategori">
              <ul className="space-y-4">
                {categories.map((c) => (
                  <li key={c.id} className="border-b border-border pb-4 last:border-0 last:pb-0">
                    <ActionForm action={saveCategory.bind(null, c.id)} className="grid grid-cols-[1fr_72px] gap-2">
                      <Field label="Nama" name="name" id={`cat-${c.id}`}>
                        <Input id={`cat-${c.id}`} name="name" defaultValue={c.name} maxLength={60} />
                      </Field>
                      <Field label="Urutan" name="sortOrder" id={`cat-sort-${c.id}`}>
                        <Input id={`cat-sort-${c.id}`} name="sortOrder" inputMode="numeric" defaultValue={String(c.sortOrder)} />
                      </Field>
                      <SubmitButton variant="outline" size="sm" className="col-span-2">
                        Simpan
                      </SubmitButton>
                    </ActionForm>
                    <ConfirmAction
                      action={setCategoryActive.bind(null, c.id)}
                      fields={{ isActive: String(!c.isActive) }}
                      label={c.isActive ? "Sembunyikan kategori" : "Tampilkan kategori"}
                      title={c.isActive ? `Sembunyikan ${c.name}?` : `Tampilkan ${c.name}?`}
                      description={c.isActive ? "Kategori dan semua menunya hilang dari website. Data tetap tersimpan." : "Kategori tampil lagi di website."}
                      confirmLabel={c.isActive ? "Sembunyikan" : "Tampilkan"}
                      variant="ghost"
                      size="sm"
                      className="mt-1"
                    />
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}
        </div>
      </div>
    </div>
  );
}
