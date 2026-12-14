import { beforeEach, describe, expect, it } from "vitest";
import { AppError } from "./errors";
import { enforce, hit } from "./rate-limit";
import { resetDb } from "../../test/db-helpers";

describe("rate limit (Postgres fixed window)", () => {
  beforeEach(resetDb);

  it("allows up to the limit, then refuses", async () => {
    for (let i = 1; i <= 3; i++) expect(await hit("t:a", 3, 600)).toEqual({ ok: true, count: i });
    expect(await hit("t:a", 3, 600)).toEqual({ ok: false, count: 4 });
  });

  it("counts keys separately", async () => {
    await hit("t:a", 1, 600);
    expect((await hit("t:b", 1, 600)).ok).toBe(true);
  });

  it("is exact under concurrent hits (no lost updates)", async () => {
    const results = await Promise.all(Array.from({ length: 20 }, () => hit("t:c", 10, 600)));
    expect(results.filter((r) => r.ok)).toHaveLength(10);
    expect(Math.max(...results.map((r) => r.count))).toBe(20);
  });

  it("enforce throws 429 with the given message", async () => {
    await enforce("t:d", 1, 600);
    const err = await enforce("t:d", 1, 600, "Terlalu banyak percobaan.").catch((e) => e);
    expect(err).toBeInstanceOf(AppError);
    expect(err.status).toBe(429);
    expect(err.message).toBe("Terlalu banyak percobaan.");
  });
});
