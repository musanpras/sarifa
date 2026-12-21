import type { Metadata, Viewport } from "next";
import { appUrl } from "@/lib/app-url";
import { Fraunces, Plus_Jakarta_Sans } from "next/font/google";
import { Providers } from "@/components/providers/providers";
import { site } from "@/lib/site";
import "./globals.css";

// Plus Jakarta Sans: drawn by an Indonesian foundry (Tokotype) for Jakarta's city identity;
// legible at small sizes on cheap phones. Fraunces: soft serif for the brand voice, like a
// hand-painted warung menu board. Reasons in DESIGN.md.
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", display: "swap" });
const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", display: "swap", axes: ["opsz"] });

const siteUrl = appUrl();

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: `${site.name}: pesan makanan & minuman di Pekanbaru`, template: `%s | ${site.name}` },
  description: "Pesan menu Sarifa untuk diambil sendiri atau diantar dalam Kota Pekanbaru. Buka 24 jam.",
  applicationName: site.name,
  appleWebApp: { capable: true, title: site.name, statusBarStyle: "default" },
  formatDetection: { telephone: false },
  openGraph: { type: "website", locale: "id_ID", siteName: site.name },
  icons: { icon: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }], apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#b23a1e",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const brand = process.env.NEXT_PUBLIC_BRAND_COLOR;
  const brandStyle = brand && /^#[0-9a-fA-F]{6}$/.test(brand) ? ({ "--brand": brand, "--ring": brand } as React.CSSProperties) : undefined;
  return (
    <html lang="id" className={`${jakarta.variable} ${fraunces.variable}`} style={brandStyle}>
      <body className="min-h-dvh">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
