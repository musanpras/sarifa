import { appUrl } from "@/lib/app-url";
import type { MetadataRoute } from "next";

const base = appUrl();

/** Public pages only. Order, account and staff pages are private and stay out. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${base}/`, changeFrequency: "daily", priority: 1 },
    { url: `${base}/menu`, changeFrequency: "daily", priority: 0.9 },
    { url: `${base}/tentang`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${base}/syarat-ketentuan`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${base}/kebijakan-privasi`, changeFrequency: "yearly", priority: 0.2 },
  ];
}
