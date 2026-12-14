import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, ConfirmAction, Field, SubmitButton } from "@/components/admin/action-form";
import { ItemForm } from "@/components/admin/item-form";
import { Check, PageHeader, Panel, Pill } from "@/components/admin/ui";
import { Notice } from "@/components/site/bits";
import { Input } from "@/components/ui/input";
import { db } from "@/lib/db";
import { deleteChoice, deleteGroup, saveChoice, saveGroup, saveItem, setItemActive } from "@/modules/admin/menu.actions";
import { requirePanel } from "@/modules/auth/guards";
import { ADMIN_ROLES } from "@/modules/auth/permissions";

export const metadata: Metadata = { title: "Ubah menu" };
export const dynamic = "force-dynamic";

export default async function EditItem({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ baru?: string }> }) {
  const { id } = await params;
  const { baru } = await searchParams;
  const user = await requirePanel(ADMIN_ROLES, `/admin/menu/${id}`);
  const item = await db.menuItem.findUnique({
    where: { id },
    include: { optionGroups: { orderBy: { sortOrder: "asc" }, include: { choices: { orderBy: { sortOrder: "asc" } } } } },
  });
  if (!item || (user.role !== "SUPER_ADMIN" && item.outletId !== user.outletId)) notFound();
  const categories = await db.category.findMany({ where: { outletId: item.outletId }, orderBy: { sortOrder: "asc" }, select: { id: true, name: true } });

  return (
    <div>
      <Link href="/admin/menu" className="inline-flex min-h-11 items-center text-sm font-semibold text-muted-foreground hover:text-foreground">
        ← Menu
      </Link>
      <PageHeader title={item.name}>
        {!item.isActive ? <Pill tone="warn">Diarsipkan</Pill> : null}
        <ConfirmAction
          action={setItemActive.bind(null, item.id)}
          fields={{ isActive: String(!item.isActive) }}
          label={item.isActive ? "Arsipkan" : "Tampilkan lagi"}
          title={item.isActive ? `Arsipkan ${item.name}?` : `Tampilkan ${item.name}?`}
          description={item.isActive ? "Menu hilang dari website. Riwayat pesanan tetap utuh dan menu bisa ditampilkan lagi." : "Menu tampil lagi di website."}
          confirmLabel={item.isActive ? "Arsipkan" : "Tampilkan"}
          variant={item.isActive ? "destructive" : "outline"}
        />
      </PageHeader>
      {baru ? (
        <Notice tone="ok" className="mb-4">
          Menu ditambahkan. Tambahkan varian atau topping di bawah bila perlu.
        </Notice>
      ) : null}

      <ItemForm action={saveItem.bind(null, item.id)} item={item} categories={categories} />

      <h2 className="mt-10 font-display text-2xl">Varian dan topping</h2>
      <p className="mt-1 text-sm text-muted-foreground">Contoh: grup &quot;Level pedas&quot; wajib pilih 1, grup &quot;Topping&quot; opsional pilih sampai 3.</p>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {item.optionGroups.map((g) => (
          <Panel
            key={g.id}
            title={g.name}
            description={`${g.required ? "Wajib" : "Opsional"} · pilih ${g.minSelect === g.maxSelect ? g.maxSelect : `${g.minSelect} sampai ${g.maxSelect}`}`}
            actions={
              <ConfirmAction
                action={deleteGroup.bind(null, item.id, g.id)}
                label="Hapus grup"
                title={`Hapus grup ${g.name}?`}
                description="Semua pilihan di grup ini ikut terhapus. Pesanan lama tidak terpengaruh."
                confirmLabel="Hapus"
                variant="ghost"
                size="sm"
              />
            }
          >
            <GroupFields action={saveGroup.bind(null, item.id, g.id)} group={g} prefix={g.id} />
            <h3 className="mt-6 text-sm font-semibold">Pilihan</h3>
            <div aria-hidden className="mt-2 grid grid-cols-[1fr_96px_64px] gap-2 pr-20 text-xs font-semibold uppercase tracking-wide text-muted-foreground max-sm:hidden">
              <span>Nama</span>
              <span>+ Harga</span>
              <span>Urutan</span>
            </div>
            <ul className="mt-1 divide-y divide-border">
              {g.choices.map((c) => (
                <li key={c.id} className="flex items-start gap-2 py-2">
                  <ChoiceFields action={saveChoice.bind(null, item.id, g.id, c.id)} choice={c} prefix={c.id} />
                  <ConfirmAction
                    action={deleteChoice.bind(null, item.id, c.id)}
                    label="Hapus"
                    title={`Hapus ${c.name}?`}
                    description="Pilihan ini hilang dari menu."
                    confirmLabel="Hapus"
                    variant="ghost"
                    className="w-[4.5rem] shrink-0"
                  />
                </li>
              ))}
              <li className="py-2">
                <p className="mb-1 text-xs font-semibold text-muted-foreground">Tambah pilihan baru</p>
                <ChoiceFields action={saveChoice.bind(null, item.id, g.id, null)} prefix={`new-${g.id}`} reset />
              </li>
            </ul>
          </Panel>
        ))}
        <Panel title="Tambah grup pilihan">
          <GroupFields action={saveGroup.bind(null, item.id, null)} prefix="new-group" reset />
        </Panel>
      </div>
    </div>
  );
}

type Action = Parameters<typeof ActionForm>[0]["action"];

function GroupFields({
  action,
  group,
  prefix,
  reset,
}: {
  action: Action;
  group?: { name: string; required: boolean; minSelect: number; maxSelect: number; sortOrder: number };
  prefix: string;
  reset?: boolean;
}) {
  return (
    <ActionForm action={action} className="grid grid-cols-3 gap-3" resetOnSuccess={reset}>
      <Field label="Nama grup" name="name" id={`${prefix}-name`} className="col-span-3">
        <Input id={`${prefix}-name`} name="name" defaultValue={group?.name} maxLength={60} placeholder="Level pedas" />
      </Field>
      <Field label="Min" name="minSelect" id={`${prefix}-min`}>
        <Input id={`${prefix}-min`} name="minSelect" inputMode="numeric" defaultValue={String(group?.minSelect ?? 0)} />
      </Field>
      <Field label="Maks" name="maxSelect" id={`${prefix}-max`}>
        <Input id={`${prefix}-max`} name="maxSelect" inputMode="numeric" defaultValue={String(group?.maxSelect ?? 1)} />
      </Field>
      <Field label="Urutan" name="sortOrder" id={`${prefix}-sort`}>
        <Input id={`${prefix}-sort`} name="sortOrder" inputMode="numeric" defaultValue={String(group?.sortOrder ?? 0)} />
      </Field>
      <Check name="required" defaultChecked={group?.required} label="Wajib dipilih" className="col-span-3" />
      <SubmitButton variant={group ? "outline" : "default"} className="col-span-3">
        {group ? "Simpan grup" : "Tambah grup"}
      </SubmitButton>
    </ActionForm>
  );
}

function ChoiceFields({ action, choice, prefix, reset }: { action: Action; choice?: { name: string; extraPrice: number; isAvailable: boolean; sortOrder: number }; prefix: string; reset?: boolean }) {
  return (
    <ActionForm action={action} className="grid min-w-0 flex-1 grid-cols-[1fr_96px_64px] gap-2" resetOnSuccess={reset}>
      <Field label="Nama pilihan" name="name" id={`${prefix}-cname`} hideLabel>
        <Input id={`${prefix}-cname`} name="name" defaultValue={choice?.name} maxLength={60} placeholder="Nama pilihan" />
      </Field>
      <Field label="Tambahan harga" name="extraPrice" id={`${prefix}-price`} hideLabel>
        <Input id={`${prefix}-price`} name="extraPrice" inputMode="numeric" defaultValue={String(choice?.extraPrice ?? 0)} />
      </Field>
      <Field label="Urutan" name="sortOrder" id={`${prefix}-csort`} hideLabel>
        <Input id={`${prefix}-csort`} name="sortOrder" inputMode="numeric" defaultValue={String(choice?.sortOrder ?? 0)} />
      </Field>
      <div className="col-span-3 flex items-center justify-between gap-2">
        <Check name="isAvailable" defaultChecked={choice?.isAvailable ?? true} label="Tersedia" />
        <SubmitButton variant="outline" size="sm">
          {choice ? "Simpan" : "Tambah pilihan"}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
