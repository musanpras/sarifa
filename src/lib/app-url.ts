/**
 * Public base URL for links (tracking, Midtrans finish, sitemap, metadata).
 * APP_URL wins; on Vercel without it, the project's production domain is used.
 */
export function appUrl(): string {
  const explicit = process.env.APP_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, "");
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (vercel) return `https://${vercel}`;
  return "http://localhost:3000";
}
