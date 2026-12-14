import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { requestOtp, verifyOtp } from "./otp.service";
import { outbox, resetDb } from "../../../test/db-helpers";

const phone = "6283333333333";
const lastCode = () => outbox.at(-1)!.body.slice(0, 6);

beforeEach(resetDb);

describe("OTP service", () => {
  it("sends a 6-digit code and stores only its hash", async () => {
    await requestOtp(phone);
    const code = lastCode();
    expect(code).toMatch(/^\d{6}$/);
    const row = await db.otpCode.findFirstOrThrow();
    expect(row.codeHash).not.toContain(code);
    expect(row.expiresAt.getTime() - row.createdAt.getTime()).toBeLessThanOrEqual(5 * 60_000 + 1000);
  });

  it("verifies the right code once", async () => {
    await requestOtp(phone);
    const code = lastCode();
    await expect(verifyOtp(phone, code)).resolves.toBeUndefined();
    await expect(verifyOtp(phone, code)).rejects.toMatchObject({ code: "OTP_NOT_FOUND" });
  });

  it("allows 5 requests per hour, then refuses", async () => {
    for (let i = 0; i < 5; i++) await requestOtp(phone);
    await expect(requestOtp(phone)).rejects.toMatchObject({ status: 429 });
  });

  it("locks the number for 15 minutes after 5 wrong codes", async () => {
    await requestOtp(phone);
    const code = lastCode();
    const wrong = code === "000000" ? "111111" : "000000";
    for (let i = 0; i < 4; i++) await expect(verifyOtp(phone, wrong)).rejects.toMatchObject({ code: "OTP_WRONG_CODE" });
    await expect(verifyOtp(phone, wrong)).rejects.toMatchObject({ code: "OTP_LOCKED" });
    await expect(verifyOtp(phone, code)).rejects.toMatchObject({ code: "OTP_LOCKED" });
    await expect(requestOtp(phone)).rejects.toMatchObject({ status: 429 });
    // after 15 minutes a new code can be requested
    await expect(requestOtp(phone, new Date(Date.now() + 16 * 60_000))).resolves.toBeTruthy();
  });

  it("rejects an expired code", async () => {
    await requestOtp(phone);
    await expect(verifyOtp(phone, lastCode(), new Date(Date.now() + 6 * 60_000))).rejects.toMatchObject({ code: "OTP_EXPIRED" });
  });

  it("only the newest code is valid", async () => {
    await requestOtp(phone);
    const first = lastCode();
    await requestOtp(phone);
    const second = lastCode();
    if (first !== second) await expect(verifyOtp(phone, first)).rejects.toBeTruthy();
    await expect(verifyOtp(phone, second)).resolves.toBeUndefined();
  });
});
