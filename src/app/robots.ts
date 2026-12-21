import { appUrl } from "@/lib/app-url";
import type { MetadataRoute } from "next";

const base = appUrl();

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/admin", "/outlet", "/kurir", "/staf", "/akun", "/checkout", "/keranjang", "/pesanan/"] }],
    sitemap: `${base}/sitemap.xml`,
  };
}
