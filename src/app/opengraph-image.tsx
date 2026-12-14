import { ImageResponse } from "next/og";
import { site } from "@/lib/site";

export const alt = "Sarifa, makanan dan minuman 24 jam di Pekanbaru";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        background: "#fbf7f1",
        color: "#211a16",
        padding: "72px 80px",
        fontFamily: "serif",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
        <div
          style={{ width: 84, height: 84, borderRadius: 20, background: "#b23a1e", color: "#fbf7f1", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 58, fontWeight: 700 }}
        >
          S
        </div>
        <div style={{ fontSize: 44, fontWeight: 700, color: "#b23a1e" }}>{site.name}</div>
      </div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ fontSize: 76, fontWeight: 700, lineHeight: 1.05, maxWidth: 900 }}>Pesan dulu, ambil atau diantar.</div>
        <div style={{ fontSize: 32, marginTop: 24, color: "#5c4f46" }}>Buka 24 jam · Pickup dan delivery kurir Sarifa</div>
      </div>
      <div style={{ display: "flex", borderTop: "4px dashed #d9cbbb", paddingTop: 24, fontSize: 26, color: "#5c4f46" }}>{site.address}</div>
    </div>,
    size,
  );
}
