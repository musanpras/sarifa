import { expect, test } from "@playwright/test";
import { staffLogin } from "./helpers";

test.describe("cross-role access is refused on the server", () => {
  test("anonymous visitors are sent to the staff login and API calls get 401", async ({ page, request }) => {
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/staf\/masuk\?next=%2Fadmin/);
    expect((await request.get("/api/outlet/queue")).status()).toBe(401);
    expect((await request.get("/api/admin/reports/export?date=2026-01-01")).status()).toBe(401);
  });

  test("a courier cannot use the outlet or admin side", async ({ page }) => {
    await staffLogin(page, "kurir.contoh", /\/kurir$/);
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/kurir$/);
    await page.goto("/outlet");
    await expect(page).toHaveURL(/\/kurir$/);
    expect((await page.request.get("/api/outlet/queue")).status()).toBe(403);
    const origin = new URL(page.url()).origin;
    const res = await page.request.post("/api/outlet/store", { data: { isOpen: false }, headers: { Origin: origin } });
    expect(res.status()).toBe(403);
  });

  test("outlet staff cannot open the admin dashboard or export reports", async ({ page }) => {
    await staffLogin(page, "staf.contoh", /\/outlet$/);
    await page.goto("/admin/pengaturan");
    await expect(page).toHaveURL(/\/outlet$/);
    expect((await page.request.get("/api/admin/reports/export?date=2026-01-01")).status()).toBe(403);
  });

  test("mutations from another origin are rejected", async ({ page }) => {
    await staffLogin(page, "staf.contoh", /\/outlet$/);
    const res = await page.request.post("/api/outlet/store", { data: { isOpen: false }, headers: { Origin: "https://evil.example" } });
    expect(res.status()).toBe(403);
  });

  test("security headers are present", async ({ request }) => {
    const res = await request.get("/menu");
    const h = res.headers();
    expect(h["content-security-policy"]).toContain("nonce-");
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["strict-transport-security"]).toContain("max-age=");
    expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  });
});
