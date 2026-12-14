// Generates the placeholder lettermark icons (cabai red tile, cream "S", ticket notches).
// Replace with the owner's real logo when available: run `node scripts/make-icons.mjs` again after editing the SVG.
import { writeFile } from "node:fs/promises";
import sharp from "sharp";

const svg = (size, { maskable = false } = {}) => {
  const pad = maskable ? size * 0.1 : 0;
  const r = maskable ? 0 : size * 0.22;
  const notch = size * 0.06;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" rx="${r}" fill="#b23a1e"/>
  <circle cx="0" cy="${size / 2}" r="${notch}" fill="#fbf7f1"/>
  <circle cx="${size}" cy="${size / 2}" r="${notch}" fill="#fbf7f1"/>
  <text x="50%" y="50%" dy="0.35em" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="${(size - pad * 2) * 0.62}" fill="#fbf7f1">S</text>
</svg>`;
};

const out = [
  ["public/icons/icon-192.png", 192, {}],
  ["public/icons/icon-512.png", 512, {}],
  ["public/icons/maskable-512.png", 512, { maskable: true }],
  ["src/app/apple-icon.png", 180, { maskable: true }],
];
for (const [file, size, opts] of out) {
  await sharp(Buffer.from(svg(size, opts)))
    .png()
    .toFile(file);
  console.log("wrote", file);
}
await writeFile("src/app/icon.svg", svg(64));
console.log("wrote src/app/icon.svg");
