import { vi } from "vitest";

if (!process.env.TEST_DATABASE_URL) throw new Error("TEST_DATABASE_URL is required for integration tests");
process.env.MIDTRANS_SERVER_KEY = "SB-Mid-server-TEST";
process.env.APP_URL = "http://localhost:3000";
process.env.MESSAGING_PROVIDER = "console";

// No network in tests: Midtrans calls fail fast unless a test overrides fetch.
vi.stubGlobal(
  "fetch",
  vi.fn(async () => new Response(JSON.stringify({ status_message: "offline in tests" }), { status: 503 })),
);
