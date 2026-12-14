import { readFile } from "node:fs/promises";
import { expect, type Page } from "@playwright/test";
import { OUTBOX } from "../playwright.config";
import { E2E_PASSWORD } from "./global-setup";

/** Latest OTP sent to a normalized phone (62...), read from the file messaging provider. */
export async function latestOtp(phone: string): Promise<string> {
  let code: string | undefined;
  await expect
    .poll(
      async () => {
        const text = await readFile(OUTBOX, "utf8").catch(() => "");
        const msgs = text
          .split("\n")
          .filter(Boolean)
          .map((l) => JSON.parse(l) as { to: string; body: string });
        code = msgs
          .reverse()
          .find((m) => m.to === phone && /kode masuk/.test(m.body))
          ?.body.match(/^(\d{6})/)?.[1];
        return code;
      },
      { timeout: 15_000 },
    )
    .toBeTruthy();
  return code!;
}

/** A unique Indonesian mobile number per test run, so OTP rate limits never collide. */
export function testPhone(): { local: string; normalized: string } {
  const tail = String(Date.now()).slice(-8);
  return { local: `0812${tail}`, normalized: `62812${tail}` };
}

export async function staffLogin(page: Page, username: string, landing: RegExp) {
  await page.goto("/staf/masuk");
  await page.getByLabel("Email atau username").fill(username);
  await page.getByLabel("Password").fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Masuk" }).click();
  await expect(page).toHaveURL(landing);
}
