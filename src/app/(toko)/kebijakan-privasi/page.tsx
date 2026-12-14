import type { Metadata } from "next";
import { DraftBanner, Prose } from "@/components/site/legal";
import { site } from "@/lib/site";

export const metadata: Metadata = { title: "Kebijakan Privasi", alternates: { canonical: "/kebijakan-privasi" } };

export default function PrivacyPage() {
  return (
    <article className="max-w-2xl pt-6 pb-12">
      <h1 className="font-display text-4xl font-semibold tracking-tight">Kebijakan Privasi</h1>
      <DraftBanner />
      <Prose>
        <p>
          Kebijakan ini menjelaskan data pribadi apa yang dikumpulkan Sarifa saat kamu memesan lewat website, untuk apa dipakai, dan hak-hakmu sesuai Undang-Undang Nomor 27 Tahun 2022 tentang
          Pelindungan Data Pribadi (UU PDP).
        </p>
        <h2>Data yang kami kumpulkan</h2>
        <ul>
          <li>Nama dan nomor WhatsApp, untuk verifikasi kode masuk dan mengirim status pesanan.</li>
          <li>Alamat antar, titik lokasi di peta dan patokan, hanya untuk pesanan delivery.</li>
          <li>Isi pesanan, nominal, metode bayar dan riwayat status pesanan.</li>
          <li>Data teknis dasar (alamat IP, jenis browser) untuk keamanan dan pembatasan percobaan masuk.</li>
        </ul>
        <p>Data kartu, rekening dan e-wallet diproses oleh penyedia pembayaran (Midtrans) dan tidak disimpan di sistem Sarifa.</p>
        <h2>Untuk apa data dipakai</h2>
        <ul>
          <li>Memproses, menyiapkan, mengantar pesanan dan menghubungi kamu jika ada kendala.</li>
          <li>Pembukuan, laporan penjualan dan pencegahan penyalahgunaan promo.</li>
          <li>Info promo lewat WhatsApp, hanya jika kamu menyetujuinya secara terpisah. Persetujuan ini bisa dicabut kapan saja di halaman akun.</li>
        </ul>
        <h2>Siapa yang bisa melihat data</h2>
        <p>
          Nomor HP dan alamat hanya terlihat oleh staf yang memproses pesananmu selama pesanan aktif, kurir yang ditugaskan untuk pesananmu, dan admin Sarifa. Data dibagikan ke pihak ketiga hanya
          sejauh diperlukan: penyedia pembayaran, penyedia WhatsApp untuk mengirim pesan, dan penyedia hosting.
        </p>
        <h2>Penyimpanan dan penghapusan</h2>
        <p>
          Kamu bisa menghapus akun dari halaman akun. Nama, nomor HP dan alamat dihapus atau dianonimkan; catatan transaksi tetap disimpan tanpa identitas untuk kewajiban pembukuan. [Masa retensi data
          transaksi: diisi pemilik.]
        </p>
        <h2>Hak kamu</h2>
        <p>
          Kamu berhak mengakses, memperbaiki, dan meminta penghapusan data pribadimu, serta menarik persetujuan pemasaran. Hubungi kami {site.whatsappCs ? "lewat WhatsApp CS" : "lewat outlet"} untuk
          permintaan tersebut.
        </p>
        <h2>Kontak</h2>
        <p>Sarifa, {site.address}. [Email kontak resmi: diisi pemilik.]</p>
      </Prose>
    </article>
  );
}
