import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
export const E2E_DB = process.env.E2E_DATABASE_URL ?? "postgresql://sarifa:sarifa@localhost:54329/sarifa_e2e";
export const OUTBOX = ".messaging-outbox-e2e.jsonl";

/**
 * End-to-end tests against a dev server on its own database (sarifa_e2e, recreated by global-setup).
 * OTP codes are read from the file messaging provider, so no WhatsApp account is needed.
 */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  globalSetup: "./e2e/global-setup.ts",
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "id-ID",
    timezoneId: "Asia/Jakarta",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "pixel-7", use: { ...devices["Pixel 7"] } },
    { name: "iphone-13", use: { ...devices["iPhone 13"], browserName: "chromium" } },
  ],
  webServer: {
    command: `next dev --port ${PORT}`,
    // robots.txt needs no database: the e2e database is created by global-setup, which runs after the server starts.
    url: `http://localhost:${PORT}/robots.txt`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      DATABASE_URL: E2E_DB,
      DIRECT_URL: E2E_DB,
      APP_URL: `http://localhost:${PORT}`,
      AUTH_SECRET: "e2e-secret-e2e-secret-e2e-secret-0123456789",
      CRON_SECRET: "e2e-cron",
      MESSAGING_PROVIDER: "file",
      MESSAGING_FILE_PATH: OUTBOX,
      MIDTRANS_SERVER_KEY: "",
      MIDTRANS_CLIENT_KEY: "",
      NEXT_PUBLIC_WHATSAPP_CS: "",
    },
  },
});
