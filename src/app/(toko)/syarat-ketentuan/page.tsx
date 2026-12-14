import type { Metadata } from "next";
import { DraftBanner, Prose } from "@/components/site/legal";

export const metadata: Metadata = { title: "Syarat & Ketentuan", alternates: { canonical: "/syarat-ketentuan" } };

export default function TermsPage() {
  return (
    <article className="max-w-2xl pt-6 pb-12">
      <h1 className="font-display text-4xl font-semibold tracking-tight">Syarat & Ketentuan</h1>
      <DraftBanner />
      <Prose>
        <h2>Pesanan</h2>
        <ul>
          <li>Harga yang tampil di website adalah harga online dan bisa berbeda dari harga di kasir outlet.</li>
          <li>Pesanan dengan pembayaran online baru diteruskan ke outlet setelah pembayaran diterima. Jika tidak dibayar sampai batas waktu, pesanan batal otomatis.</li>
          <li>Outlet dapat menolak pesanan dengan alasan, misalnya stok habis. Jika pesanan sudah dibayar online, dana dikembalikan ke metode pembayaran asal.</li>
          <li>Pesanan bisa dibatalkan sendiri sebelum mulai disiapkan. Setelah itu, hubungi CS Sarifa.</li>
        </ul>
        <h2>Pickup</h2>
        <ul>
          <li>Tunjukkan kode pesanan di kasir. Pesanan yang tidak diambil sampai 2 jam setelah siap (atau setelah jadwal ambil) ditandai tidak diambil dan tidak dapat dikembalikan dananya.</li>
        </ul>
        <h2>Delivery</h2>
        <ul>
          <li>Delivery hanya dalam area yang ditentukan outlet di Kota Pekanbaru. Pastikan titik peta, alamat dan nomor WhatsApp benar.</li>
          <li>
            Jika kurir tidak bisa menghubungi penerima, pesanan dapat ditandai gagal antar. Untuk pembayaran tunai, pesanan batal; untuk pembayaran online, pengembalian dana diputuskan admin Sarifa.
          </li>
        </ul>
        <h2>Voucher</h2>
        <ul>
          <li>Maksimal satu voucher per pesanan. Syarat setiap voucher (periode, kuota, minimum belanja) tercantum saat voucher dipakai.</li>
          <li>Voucher khusus aplikasi tidak bisa dipakai di website.</li>
          <li>Voucher dikembalikan jika pesanan batal atau direfund penuh selama periode voucher masih berlaku.</li>
        </ul>
        <h2>Lain-lain</h2>
        <p>[Ketentuan tambahan, penyelesaian sengketa, dan identitas usaha: diisi pemilik setelah ditinjau.]</p>
      </Prose>
    </article>
  );
}
