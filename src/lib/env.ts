import "server-only";
import { z } from "zod";
import { appUrl } from "./app-url";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_URL: z
    .string()
    .optional()
    .transform(() => appUrl())
    .pipe(z.string().url()),
  DATABASE_URL: z.string().min(1),
  AUTH_SECRET: z.string().min(32, "AUTH_SECRET harus minimal 32 karakter"),
  CRON_SECRET: z.string().optional(),
  NEXT_PUBLIC_WHATSAPP_CS: z.string().optional().default(""),
  OWNER_WHATSAPP: z.string().optional().default(""),
  /** "true" while NEXT_PUBLIC_WHATSAPP_CS is a stand-in number; the admin overview keeps warning until it is removed. */
  WHATSAPP_CS_TEMPORARY: z
    .string()
    .optional()
    .transform((v) => v === "true"),
  MIDTRANS_SERVER_KEY: z.string().optional().default(""),
  MIDTRANS_CLIENT_KEY: z.string().optional().default(""),
  MIDTRANS_IS_PRODUCTION: z
    .string()
    .optional()
    .transform((v) => v === "true"),
  MESSAGING_PROVIDER: z.enum(["console", "file", "fonnte"]).default("console"),
  FONNTE_TOKEN: z.string().optional().default(""),
  MESSAGING_FILE_PATH: z.string().optional().default(""),
  ALLOW_CONSOLE_OTP: z
    .string()
    .optional()
    .transform((v) => v === "true"),
  BLOB_READ_WRITE_TOKEN: z.string().optional().default(""),
});

export type Env = z.infer<typeof schema>;

let cached: Env | null = null;

/** Validated server environment. Read lazily so `next build` works without secrets. */
export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Environment tidak valid: ${issues}`);
  }
  cached = parsed.data;
  return cached;
}

export const isProduction = () => process.env.NODE_ENV === "production";
