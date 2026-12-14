import { execSync } from "node:child_process";
import { rm } from "node:fs/promises";
import { hash } from "@node-rs/argon2";
import { Client } from "pg";
import { E2E_DB, OUTBOX } from "../playwright.config";

export const E2E_PASSWORD = "e2e-Password-123";

/** Fresh database for every run: drop, migrate, seed, then give seeded staff a known password. */
export default async function globalSetup() {
  const url = new URL(E2E_DB);
  const dbName = url.pathname.slice(1);
  const admin = new URL(E2E_DB);
  admin.pathname = "/postgres";

  const c = new Client({ connectionString: admin.toString() });
  await c.connect();
  await c.query(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`);
  await c.query(`CREATE DATABASE "${dbName}"`);
  await c.end();

  const env = { ...process.env, DATABASE_URL: E2E_DB, DIRECT_URL: E2E_DB, SEED_ADMIN_EMAIL: "admin@e2e.test", SEED_ADMIN_NAME: "Admin E2E", SEED_OUTLET_COORDS: "" };
  execSync("npx prisma migrate deploy", { env, stdio: "inherit" });
  execSync("npx tsx prisma/seed.ts", { env, stdio: "pipe" }); // output holds temp passwords: keep it out of logs

  const db = new Client({ connectionString: E2E_DB });
  await db.connect();
  const passwordHash = await hash(E2E_PASSWORD, { memoryCost: 19456, timeCost: 2, parallelism: 1 });
  await db.query(`UPDATE "User" SET "passwordHash" = $1, "mustChangePassword" = false WHERE role <> 'CUSTOMER'`, [passwordHash]);
  await db.end();

  await rm(OUTBOX, { force: true });
}
