import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { AppError } from "@/lib/errors";
import { randomToken } from "@/lib/crypto";
import { env } from "@/lib/env";

const MAX_BYTES = 4 * 1024 * 1024;
const ACCEPTED = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/heic", "image/heif"];

/**
 * Normalizes an uploaded photo (rotate by EXIF, strip metadata, max 1600 px, WebP) and stores it.
 * Production: Vercel Blob (BLOB_READ_WRITE_TOKEN). Local dev without a token: public/uploads.
 */
export async function storeImage(file: File, folder: "menu" | "outlet"): Promise<string> {
  if (!file || file.size === 0) throw new AppError("Pilih foto terlebih dahulu.", 422);
  if (file.size > MAX_BYTES) throw new AppError("Ukuran foto maksimal 4 MB.", 422);
  if (file.type && !ACCEPTED.includes(file.type)) throw new AppError("Format foto harus JPG, PNG, WebP atau HEIC.", 422);

  let output: Buffer;
  try {
    output = await sharp(Buffer.from(await file.arrayBuffer()))
      .rotate()
      .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
  } catch {
    throw new AppError("File ini tidak bisa dibaca sebagai foto.", 422);
  }

  const name = `${folder}/${Date.now()}-${randomToken(6)}.webp`;
  const token = env().BLOB_READ_WRITE_TOKEN;
  if (token) {
    const { put } = await import("@vercel/blob");
    const blob = await put(name, output, { access: "public", contentType: "image/webp", token, addRandomSuffix: false });
    return blob.url;
  }
  if (process.env.VERCEL) throw new AppError("Penyimpanan foto belum dikonfigurasi (BLOB_READ_WRITE_TOKEN).", 503);
  const dir = path.join(process.cwd(), "public", "uploads", folder);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(process.cwd(), "public", "uploads", name), output);
  return `/uploads/${name}`;
}
