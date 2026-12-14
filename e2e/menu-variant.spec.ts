import { expect, test } from "@playwright/test";

test("adds an item with a required variant and an optional topping to the cart", async ({ page }) => {
  await page.goto("/menu");
  await page.getByRole("button", { name: "Kopi Susu Gula Aren (CONTOH), lihat detail" }).click();

  const sheet = page.getByRole("dialog");
  await expect(sheet.getByRole("heading", { name: "Kopi Susu Gula Aren (CONTOH)" })).toBeVisible();
  // Required single-choice groups start on their first available choice; switch size and add a topping.
  await sheet.getByText("Besar", { exact: true }).click();
  await sheet.getByText("Cincau", { exact: true }).click();
  await sheet.getByRole("button", { name: /^Tambah ·/ }).click();

  await expect(page.getByText("Kopi Susu Gula Aren (CONTOH) masuk keranjang")).toBeVisible();
  await page.goto("/keranjang");
  await expect(page.getByText("Kopi Susu Gula Aren (CONTOH)")).toBeVisible();
  await expect(page.getByText("Besar, Normal, Cincau")).toBeVisible();
});
