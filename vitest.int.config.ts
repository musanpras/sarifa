import { defineConfig } from "vitest/config";
import path from "node:path";

// Full suite: unit + integration tests against a real Postgres (TEST_DATABASE_URL), run serially.
// Coverage for the pricing and voucher modules is measured here because the voucher
// service (row locks, budgets) can only be exercised against a database.
export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src"), "server-only": path.resolve(__dirname, "test/server-only-stub.ts") } },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    setupFiles: ["test/setup.ts", "test/int-setup.ts"],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 30_000,
    coverage: {
      provider: "v8",
      include: ["src/modules/pricing/**/*.ts", "src/modules/voucher/**/*.ts"],
      exclude: ["**/*.test.ts"],
      reporter: ["text", "json-summary"],
      thresholds: { lines: 90, functions: 90, branches: 90, statements: 90 },
    },
  },
});
