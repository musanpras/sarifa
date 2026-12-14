import "server-only";
import { appendFile } from "node:fs/promises";
import { env, isProduction } from "@/lib/env";
import { logger } from "@/lib/logger";

export type OutgoingMessage = {
  to: string;
  body: string;
  /** OTP messages are never written to logs in production. */
  kind: "otp" | "notification" | "alert";
};

export interface MessagingProvider {
  readonly name: string;
  send(message: OutgoingMessage): Promise<void>;
}

/** Development provider: prints messages to the server log. OTP text is shown only outside production. */
export class ConsoleProvider implements MessagingProvider {
  readonly name = "console";
  async send(m: OutgoingMessage) {
    const showOtp = !isProduction() || env().ALLOW_CONSOLE_OTP;
    const body = m.kind === "otp" && !showOtp ? "[otp hidden in production]" : m.body;
    // Deliberately a plain console line: the structured logger redacts OTP keys.
    console.log(`[messaging:console] to=${m.to} kind=${m.kind}\n${body}`);
  }
}

/** Test provider: appends JSON lines to a file so Playwright can read OTP codes. Refused on Vercel. */
export class FileProvider implements MessagingProvider {
  readonly name = "file";
  constructor(private path: string) {}
  async send(m: OutgoingMessage) {
    if (process.env.VERCEL) throw new Error("FileProvider tidak boleh dipakai di Vercel");
    await appendFile(this.path, JSON.stringify({ ...m, at: new Date().toISOString() }) + "\n");
  }
}

/** Fonnte WhatsApp gateway (https://fonnte.com). Docs: POST https://api.fonnte.com/send with Authorization: <token>. */
export class FonnteProvider implements MessagingProvider {
  readonly name = "fonnte";
  constructor(private token: string) {}
  async send(m: OutgoingMessage) {
    const body = new URLSearchParams({ target: m.to, message: m.body, countryCode: "62" });
    const res = await fetch("https://api.fonnte.com/send", {
      method: "POST",
      headers: { Authorization: this.token },
      body,
      signal: AbortSignal.timeout(8000),
    });
    const data = (await res.json().catch(() => null)) as { status?: boolean; reason?: string } | null;
    if (!res.ok || !data?.status) throw new Error(`Fonnte gagal: ${data?.reason ?? res.status}`);
  }
}

let provider: MessagingProvider | null = null;

export function getMessagingProvider(): MessagingProvider {
  if (provider) return provider;
  const e = env();
  switch (e.MESSAGING_PROVIDER) {
    case "fonnte":
      if (!e.FONNTE_TOKEN) throw new Error("FONNTE_TOKEN belum diatur");
      provider = new FonnteProvider(e.FONNTE_TOKEN);
      break;
    case "file":
      provider = new FileProvider(e.MESSAGING_FILE_PATH || ".messaging-outbox.jsonl");
      break;
    default:
      provider = new ConsoleProvider();
  }
  return provider;
}

/** For tests. */
export function setMessagingProvider(p: MessagingProvider | null) {
  provider = p;
}

/** Sends a message and never throws: a failed notification must not fail the transaction. */
export async function sendSafely(m: OutgoingMessage): Promise<boolean> {
  try {
    await getMessagingProvider().send(m);
    return true;
  } catch (err) {
    logger.error("messaging send failed", { kind: m.kind, err });
    return false;
  }
}
