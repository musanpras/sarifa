"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { AppError, notFound } from "@/lib/errors";
import { requirePermission } from "@/modules/auth/guards";
import { adminOutletId, assertOwnRecord, f, formToObject, handle, type FormState } from "./action-utils";
import { audit, diff } from "./audit";
import { storeImage } from "./upload";

function refreshMenu(itemId?: string) {
  revalidatePath("/admin/menu");
  if (itemId) revalidatePath(`/admin/menu/${itemId}`);
  revalidatePath("/menu");
  revalidatePath("/");
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

const categorySchema = z.object({ name: f.required("Nama kategori", 60), sortOrder: f.int("Urutan", 0, 999) });

export async function saveCategory(categoryId: string | null, _: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    const user = await requirePermission("menu.manage");
    const input = categorySchema.parse(formToObject(form));
    if (categoryId) {
      const before = await db.category.findUnique({ where: { id: categoryId } });
      if (!before) throw notFound();
      await assertOwnRecord(user, before.outletId);
      await db.category.update({ where: { id: categoryId }, data: input });
      const d = diff(before, input);
      if (d.changed) await audit({ actorId: user.id, action: "category.update", entity: "Category", entityId: categoryId, before: d.before, after: d.after });
    } else {
      const outletId = await adminOutletId(user);
      const c = await db.category.create({ data: { ...input, outletId } });
      await audit({ actorId: user.id, action: "category.create", entity: "Category", entityId: c.id, after: input });
    }
    refreshMenu();
    return { ok: true, message: categoryId ? "Kategori disimpan." : "Kategori ditambahkan." };
  });
}

export async function setCategoryActive(categoryId: string, _: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    const user = await requirePermission("menu.manage");
    const isActive = form.get("isActive") === "true";
    const c = await db.category.findUnique({ where: { id: categoryId } });
    if (!c) throw notFound();
    await assertOwnRecord(user, c.outletId);
    await db.category.update({ where: { id: categoryId }, data: { isActive } });
    await audit({ actorId: user.id, action: isActive ? "category.restore" : "category.archive", entity: "Category", entityId: categoryId });
    refreshMenu();
    return { ok: true, message: isActive ? "Kategori ditampilkan lagi." : "Kategori disembunyikan." };
  });
}

// ---------------------------------------------------------------------------
// Items
// ---------------------------------------------------------------------------

const itemSchema = z.object({
  name: f.required("Nama menu", 80),
  description: f.text(400),
  categoryId: z.string().min(1, "Pilih kategori."),
  priceOutlet: f.rupiah("Harga di outlet"),
  priceOnline: f.rupiah("Harga online"),
  isAvailable: f.checkbox(),
  shippableByCourier: f.checkbox(),
  shelfLifeHours: f.optionalInt(1, 24 * 365),
  sortOrder: f.int("Urutan", 0, 999),
  removePhoto: f.checkbox(),
});

export async function saveItem(itemId: string | null, _: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    const user = await requirePermission("menu.manage");
    const { removePhoto, ...input } = itemSchema.parse(formToObject(form));
    const outletId = await adminOutletId(user);
    const category = await db.category.findUnique({ where: { id: input.categoryId } });
    if (!category) throw new AppError("Kategori tidak ditemukan.", 422);
    await assertOwnRecord(user, category.outletId);

    const photo = form.get("photo");
    let imageUrl: string | null | undefined;
    if (photo instanceof File && photo.size > 0) imageUrl = await storeImage(photo, "menu");
    else if (removePhoto) imageUrl = null;

    const data = { ...input, ...(imageUrl !== undefined ? { imageUrl } : {}) };
    let id = itemId;
    if (itemId) {
      const before = await db.menuItem.findUnique({ where: { id: itemId } });
      if (!before) throw notFound();
      await assertOwnRecord(user, before.outletId);
      await db.menuItem.update({ where: { id: itemId }, data });
      const d = diff(before, data);
      // Price and availability changes are audited (PRD FR-30).
      if (d.changed) await audit({ actorId: user.id, action: "menu.update", entity: "MenuItem", entityId: itemId, before: d.before, after: d.after });
    } else {
      const item = await db.menuItem.create({ data: { ...data, outletId: category.outletId ?? outletId } });
      id = item.id;
      await audit({ actorId: user.id, action: "menu.create", entity: "MenuItem", entityId: item.id, after: { name: item.name, priceOutlet: item.priceOutlet, priceOnline: item.priceOnline } });
    }
    refreshMenu(id!);
    if (!itemId) redirect(`/admin/menu/${id}?baru=1`);
    return { ok: true, message: "Menu disimpan." };
  });
}

export async function setItemActive(itemId: string, _: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    const user = await requirePermission("menu.manage");
    const isActive = form.get("isActive") === "true";
    const item = await db.menuItem.findUnique({ where: { id: itemId } });
    if (!item) throw notFound();
    await assertOwnRecord(user, item.outletId);
    // Archive instead of delete: past orders keep their item snapshot either way, and the menu can come back.
    await db.menuItem.update({ where: { id: itemId }, data: { isActive } });
    await audit({ actorId: user.id, action: isActive ? "menu.restore" : "menu.archive", entity: "MenuItem", entityId: itemId, before: { name: item.name } });
    refreshMenu(itemId);
    return { ok: true, message: isActive ? "Menu ditampilkan lagi." : "Menu diarsipkan." };
  });
}

// ---------------------------------------------------------------------------
// Option groups and choices
// ---------------------------------------------------------------------------

const groupSchema = z
  .object({
    name: f.required("Nama grup", 60),
    required: f.checkbox(),
    minSelect: f.int("Minimal pilih", 0, 20),
    maxSelect: f.int("Maksimal pilih", 1, 20),
    sortOrder: f.int("Urutan", 0, 999),
  })
  .superRefine((g, ctx) => {
    if (g.maxSelect < g.minSelect) ctx.addIssue({ code: "custom", path: ["maxSelect"], message: "Maksimal tidak boleh lebih kecil dari minimal." });
    if (g.required && g.minSelect < 1) ctx.addIssue({ code: "custom", path: ["minSelect"], message: "Grup wajib harus minimal pilih 1." });
  })
  .transform((g) => ({ ...g, minSelect: g.required ? Math.max(1, g.minSelect) : g.minSelect }));

async function ownItem(itemId: string) {
  const user = await requirePermission("menu.manage");
  const item = await db.menuItem.findUnique({ where: { id: itemId } });
  if (!item) throw notFound();
  await assertOwnRecord(user, item.outletId);
  return { user, item };
}

export async function saveGroup(itemId: string, groupId: string | null, _: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    const { user } = await ownItem(itemId);
    const input = groupSchema.parse(formToObject(form));
    if (groupId) {
      const before = await db.optionGroup.findFirst({ where: { id: groupId, menuItemId: itemId } });
      if (!before) throw notFound();
      await db.optionGroup.update({ where: { id: groupId }, data: input });
      const d = diff(before, input);
      if (d.changed) await audit({ actorId: user.id, action: "option_group.update", entity: "OptionGroup", entityId: groupId, before: d.before, after: d.after });
    } else {
      const g = await db.optionGroup.create({ data: { ...input, menuItemId: itemId } });
      await audit({ actorId: user.id, action: "option_group.create", entity: "OptionGroup", entityId: g.id, after: input });
    }
    refreshMenu(itemId);
    return { ok: true, message: "Grup pilihan disimpan." };
  });
}

export async function deleteGroup(itemId: string, groupId: string, _: FormState): Promise<FormState> {
  return handle(async () => {
    const { user } = await ownItem(itemId);
    const g = await db.optionGroup.findFirst({ where: { id: groupId, menuItemId: itemId }, include: { choices: true } });
    if (!g) throw notFound();
    await db.optionGroup.delete({ where: { id: groupId } });
    await audit({ actorId: user.id, action: "option_group.delete", entity: "OptionGroup", entityId: groupId, before: { name: g.name, choices: g.choices.map((c) => c.name) } });
    refreshMenu(itemId);
    return { ok: true, message: "Grup pilihan dihapus." };
  });
}

const choiceSchema = z.object({ name: f.required("Nama pilihan", 60), extraPrice: f.rupiah("Tambahan harga"), isAvailable: f.checkbox(), sortOrder: f.int("Urutan", 0, 999) });

export async function saveChoice(itemId: string, groupId: string, choiceId: string | null, _: FormState, form: FormData): Promise<FormState> {
  return handle(async () => {
    const { user } = await ownItem(itemId);
    const group = await db.optionGroup.findFirst({ where: { id: groupId, menuItemId: itemId } });
    if (!group) throw notFound();
    const input = choiceSchema.parse(formToObject(form));
    if (choiceId) {
      const before = await db.optionChoice.findFirst({ where: { id: choiceId, groupId } });
      if (!before) throw notFound();
      await db.optionChoice.update({ where: { id: choiceId }, data: input });
      const d = diff(before, input);
      if (d.changed) await audit({ actorId: user.id, action: "option_choice.update", entity: "OptionChoice", entityId: choiceId, before: d.before, after: d.after });
    } else {
      const c = await db.optionChoice.create({ data: { ...input, groupId } });
      await audit({ actorId: user.id, action: "option_choice.create", entity: "OptionChoice", entityId: c.id, after: input });
    }
    refreshMenu(itemId);
    return { ok: true, message: "Pilihan disimpan." };
  });
}

export async function deleteChoice(itemId: string, choiceId: string, _: FormState): Promise<FormState> {
  return handle(async () => {
    const { user } = await ownItem(itemId);
    const c = await db.optionChoice.findFirst({ where: { id: choiceId, group: { menuItemId: itemId } } });
    if (!c) throw notFound();
    await db.optionChoice.delete({ where: { id: choiceId } });
    await audit({ actorId: user.id, action: "option_choice.delete", entity: "OptionChoice", entityId: choiceId, before: { name: c.name, extraPrice: c.extraPrice } });
    refreshMenu(itemId);
    return { ok: true, message: "Pilihan dihapus." };
  });
}
