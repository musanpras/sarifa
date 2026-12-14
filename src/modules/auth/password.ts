import "server-only";
import { hash, verify } from "@node-rs/argon2";
import { randomToken } from "@/lib/crypto";

export const hashPassword = (password: string) => hash(password, { memoryCost: 19456, timeCost: 2, parallelism: 1 });

export async function verifyPassword(passwordHash: string | null | undefined, password: string): Promise<boolean> {
  if (!passwordHash) return false;
  try {
    return await verify(passwordHash, password);
  } catch {
    return false;
  }
}

/** Readable temporary password for new staff accounts, shown once. */
export function temporaryPassword(): string {
  return randomToken(9).replace(/[-_]/g, "x");
}
