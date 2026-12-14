import { expect, test } from "@playwright/test";
import { latestOtp, staffLogin, testPhone } from "./helpers";

/**
 * Full cash-on-delivery flow across three roles:
 * guest orders delivery, outlet accepts and assigns, courier delivers and takes cash, customer sees "Selesai".
 */
test("delivery paid in cash goes from checkout to completed", async ({ page, browser }) => {
  const phone = testPhone();

  // Customer: one item without options.
  await page.goto("/menu");
  await page.getByRole("button", { name: "Tambah Es Jeruk Peras (CONTOH)" }).click();
  await page.goto("/checkout");

  await page.getByRole("radio", { name: /Diantar/ }).click();
  const map = page.locator(".leaflet-container");
  await expect(map).toBeVisible();
  const box = (await map.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2 + 40, box.y + box.height / 2 + 30);
  await page.getByLabel("Detail alamat").fill("Rumah cat hijau, pagar hitam (alamat uji E2E)");

  await page.getByLabel("Nama").fill("Pelanggan E2E");
  await page.getByLabel("Nomor WhatsApp").fill(phone.local);
  await page.getByRole("button", { name: "Kirim kode" }).click();
  await page.getByLabel(/Kode dari WhatsApp/).fill(await latestOtp(phone.normalized));
  await page.getByRole("button", { name: "Verifikasi" }).click();
  await expect(page.getByText(/terverifikasi/)).toBeVisible();

  await page.getByText("Bayar tunai ke kurir").click();
  await page.getByRole("checkbox", { name: /Syarat & Ketentuan/ }).check();
  await page.getByRole("button", { name: "Pesan sekarang" }).click();

  await expect(page).toHaveURL(/\/pesanan\/SRF-/);
  await expect(page.getByRole("heading", { name: "Pesanan masuk ke outlet" })).toBeVisible();
  const code = page.url().match(/SRF-\d{6}-[A-Z0-9]{4}/)![0];

  // Outlet staff: accept, prepare, assign the courier.
  const staffCtx = await browser.newContext();
  const staff = await staffCtx.newPage();
  await staffLogin(staff, "staf.contoh", /\/outlet$/);
  const card = staff.locator("article", { hasText: code });
  await card.getByRole("button", { name: "Terima pesanan" }).click();
  // On a phone the board shows one column at a time; accepted orders move to "Diproses".
  const tab = (name: RegExp) => staff.getByRole("tab", { name });
  if (await tab(/Diproses/).isVisible()) await tab(/Diproses/).click();
  await card.getByRole("button", { name: "Mulai siapkan" }).click();
  await card.getByLabel("Tugaskan kurir").selectOption({ label: "Kurir Contoh" });
  await card.getByRole("button", { name: "Tugaskan" }).click();
  if (await tab(/Siap/).isVisible()) await tab(/Siap/).click();
  await expect(card.getByText("Kurir: Kurir Contoh")).toBeVisible();
  await staffCtx.close();

  // Courier: depart, take cash, complete.
  const courierCtx = await browser.newContext();
  const courier = await courierCtx.newPage();
  await staffLogin(courier, "kurir.contoh", /\/kurir$/);
  const job = courier.locator("article", { hasText: code });
  await job.getByRole("button", { name: "Ambil pesanan dan berangkat" }).click();
  await job.getByRole("button", { name: /^Tunai .* sudah diterima$/ }).click();
  await job.getByRole("button", { name: "Pesanan sudah diterima pelanggan" }).click();
  await expect(job).toHaveCount(0);
  await expect(courier.locator("li", { hasText: code.slice(-4) })).toContainText("Selesai");
  await courierCtx.close();

  // Customer page polls and lands on completed.
  await expect(page.getByRole("heading", { name: "Selesai" })).toBeVisible({ timeout: 20_000 });
});
