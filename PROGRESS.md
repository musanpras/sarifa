# Progres Sarifa Web

Terakhir diperbarui: 21 Desember 2026.

## Ringkasan

Fase 1 sampai 10 selesai. Kode ada di GitHub [`musanpras/sarifa`](https://github.com/musanpras/sarifa) (branch `main`) dan CI pertama lulus. Sudah live di https://sarifa.vercel.app (Vercel, region sin1) dengan database Neon Singapore. Fase 0 (sebagian) dan 12 menunggu akun dan data dari pemilik (lihat bagian **Yang perlu disiapkan pemilik**).

## Hasil verifikasi terakhir

| Pemeriksaan | Hasil |
| --- | --- |
| `npm run lint` | lulus, 0 peringatan |
| `npm run typecheck` | lulus |
| `npm run format:check` | lulus |
| `npm run test:coverage` (unit + integrasi Postgres) | 169 test lulus (13 file) |
| Coverage modul `pricing` + `voucher` | statements 99%, branches 97.8%, functions 100%, lines 100% (batas 90%) |
| `npm run build` | lulus |
| `npm run test:e2e` (Playwright, profil Pixel 7 dan iPhone 13) | 14 test lulus |
| CI GitHub Actions (`.github/workflows/ci.yml`) | run pertama di `main` lulus semua langkah: lint, typecheck, format, test + coverage dengan Postgres, build, E2E Playwright (21 Des 2026) |

### Lighthouse mobile

Diukur dengan Lighthouse 12 di build produksi lokal (`next start`, localhost, simulasi throttling mobile bawaan Lighthouse), tiga kali untuk halaman menu dengan hasil sama. Angka di Vercel bisa berbeda; ukur ulang setelah deploy.

| Halaman | Performance | Accessibility | Best Practices | SEO | LCP |
| --- | --- | --- | --- | --- | --- |
| `/menu` | 94 | 100 | 100 | 100 | 3,2 s |
| `/` | 95 | 100 | 100 | 100 | 3,0 s |
| `/checkout` | 90 | 100 | 100 | 63 | 3,6 s |

SEO checkout rendah karena halaman itu sengaja `noindex`. Pengukuran pertama menu memberi Performance 89; penyebabnya file font Fraunces 121 KB yang memuat sumbu `SOFT` yang tidak dipakai. Setelah sumbu itu dibuang, font turun ke 68 KB dan skor naik ke 94.

## Fase

- [ ] **Fase 0, prasyarat.** GitHub sudah ada. Akun lain menunggu pemilik, lihat daftar di bawah.
- [x] **Fase 1, inisialisasi.** Next.js 16, TypeScript, Tailwind 4, shadcn, Zod, Prisma 7, TanStack Query, Vitest, Playwright, Prettier, ESLint, struktur `src/modules/*`, `.env.example`, README, CI. Sudah di-push ke `musanpras/sarifa`.
- [x] **Fase 2, database dan seed.** Skema lengkap dengan `outletId` di setiap data, migrasi `init` dan `outlet_photo`, seed idempoten (outlet 24 jam, ongkir Rp 0, 10 menu CONTOH, super admin, staf dan kurir contoh dengan password sementara yang dicetak sekali).
- [x] **Fase 3, autentikasi dan peran.** OTP WhatsApp (hash, 5 menit, 5/jam, kunci 15 menit), login password staf (argon2), sesi cookie httpOnly, proxy proteksi route, guard di server untuk setiap route dan action, hapus akun dengan anonimisasi.
- [x] **Fase 4, katalog dan keranjang.** Beranda, menu dengan kategori dan pencarian, bottom sheet varian, keranjang localStorage untuk tamu dan database untuk member, harga dan stok dihitung ulang server.
- [x] **Fase 5, checkout, harga, voucher.** `calculatePricing()` murni, voucher dengan row lock, kuota dan anggaran atomik, `appOnly` ditolak di web, radius delivery, slot pickup 15 menit sampai 24 jam, idempotency key.
- [x] **Fase 6, pembayaran.** Midtrans Snap via `fetch`, webhook dengan signature SHA-512 dan dedupe, cek status ke Midtrans sebelum membatalkan, lazy expiry, bayar setelah batal ditandai perlu refund. Diuji dengan test integrasi (gateway ditiru); **belum diuji ke sandbox Midtrans sungguhan** karena belum ada kunci.
- [x] **Fase 7, panel outlet dan kurir.** Antrean polling 3 detik dengan bunyi berulang dan hitung mundur, terima/tolak dengan alasan, tugaskan atau ganti kurir, konfirmasi bayar di kasir, tutup toko/delivery, stok habis per menu dan per pilihan, struk thermal 58/80 mm. Panel kurir dengan rute Google Maps, telepon, WhatsApp, tunai diterima, gagal antar dengan alasan, rekap tunai harian. E2E alur COD penuh lulus.
- [x] **Fase 8, dashboard admin.** Ringkasan dengan daftar persiapan rilis, pesanan (cari, filter, detail, batal, catat refund), menu (kategori, menu, varian, foto WebP ke Vercel Blob), voucher, setoran tunai, laporan harian dan ekspor CSV, pengaturan outlet, pengguna dan peran, audit log.
- [x] **Fase 9, notifikasi, legal, SEO, PWA.** Notifikasi WhatsApp lewat `MessagingProvider` (gagal kirim tidak menggagalkan transaksi), halaman legal berlabel "DRAF, wajib ditinjau pemilik sebelum rilis", metadata, Open Graph image, sitemap, robots, schema.org `Restaurant`, manifest dan ikon PWA.
- [x] **Fase 10, pengujian akhir.** Lihat tabel di atas. Cek keamanan: header keamanan, penolakan lintas peran, penolakan mutasi dari origin lain diuji di `e2e/access.spec.ts`; rate limit (dipakai di OTP, login, voucher, checkout) diuji di `src/lib/rate-limit.int.test.ts`, termasuk hit bersamaan.
- [x] **Fase 11, deploy ke Vercel.** 21 Des 2026. Project `musanpras-projects/sarifa` terhubung ke GitHub (push `main` = deploy production). Neon `sarifa-db` (sin1) via Vercel Marketplace, dipakai Production dan Preview. Dua migrasi teraplikasi saat build. Seed production sekali: outlet Sarifa Pelita (koordinat placeholder), 10 menu CONTOH, akun super admin pemilik, `staf.contoh`, `kurir.contoh`; password sementara hanya diberikan langsung ke pemilik. Smoke test: `/`, `/menu`, `/checkout`, `/staf/masuk` 200; `/api/health` db ok; `/admin` dialihkan ke login; header CSP, HSTS, X-Frame-Options aktif. Belum diuji: pembayaran Midtrans dan OTP WhatsApp (menunggu akun).
- [ ] **Fase 12, publish.** Menunggu domain, persetujuan legal, akun Midtrans production.

Catatan: semua pekerjaan dibuat dalam satu sesi lalu di-commit per fase di akhir sesi, bukan di setiap akhir fase.

## Yang perlu disiapkan pemilik

Kode tidak mengarang kredensial apa pun. Mohon siapkan lalu kirimkan nilainya (atau isi sendiri di Vercel):

1. ~~**GitHub**~~: sudah, `musanpras/sarifa`. Repo saat ini **publik**; ubah ke private di Settings bila tidak ingin kode terbuka.
2. ~~**Vercel**~~: sudah. Paket Hobby hanya untuk non-komersial; naikkan ke Pro sebelum menerima pesanan sungguhan.
3. ~~**Neon**~~: sudah, `sarifa-db` region Singapore. Production dan Preview memakai database yang sama, jadi deploy preview juga menjalankan migrasi ke database production. Pisahkan dengan branch Neon bila mulai ada perubahan skema di branch lain.
4. **Midtrans sandbox**: Server Key dan Client Key sandbox.
5. ~~**Vercel Blob**~~: sudah, store `sarifa-media`.
6. **WhatsApp API** (boleh menyusul): selama belum ada, OTP hanya tercatat di log server, jadi pelanggan sungguhan **belum bisa login atau checkout** di production. Kode sudah mendukung Fonnte. PRD menyarankan penyedia resmi (BSP) seperti Qontak atau Wati; bila memilih itu, perlu satu kelas provider baru (sekitar 30 baris).
7. **Data bagian 0 prompt** yang masih kosong:
   - `KOORDINAT_OUTLET`: titik asli outlet. Sekarang memakai titik perkiraan di Pekanbaru, dan admin melihat peringatan sampai diganti.
   - `NO_WHATSAPP_CS`: **sementara** memakai nomor pribadi pemilik, diisi hanya di env Vercel (bukan di repo) dengan penanda `WHATSAPP_CS_TEMPORARY=true`. Dashboard admin terus memberi peringatan sampai nomor diganti ke nomor Sarifa dan penanda dihapus. Peringatan pemilik (refund, nominal tidak cocok) juga ke nomor ini selama `OWNER_WHATSAPP` kosong.
   - `EMAIL_ADMIN_AWAL`: email super admin pertama.
   - `DOMAIN`: bila ada.
   - `WARNA_BRAND`: sekarang merah cabai `#b23a1e` (bisa diganti lewat `NEXT_PUBLIC_BRAND_COLOR`).
8. **Konten**: logo, foto outlet, foto dan menu asli beserta harga outlet dan harga online.
9. **Tinjauan legal**: Kebijakan Privasi dan Syarat & Ketentuan masih draf.

## Keputusan dan alasannya

- **Cache Components dimatikan** (`cacheComponents: false`). Hampir semua layar adalah data pesanan yang dibaca per request, dan CSP berbasis nonce membuat halaman dirender dinamis. Model dinamis klasik lebih sederhana dan pengaturan outlet langsung berlaku tanpa revalidasi.
- **Pajak dihitung setelah diskon**, sesuai urutan di PRD (subtotal, diskon, pajak dan biaya, ongkir, subsidi).
- **Subsidi ongkir selalu Rp 0 di website.** PRD menjadikannya keuntungan aplikasi; nilainya disiapkan di pengaturan outlet untuk aplikasi nanti.
- **Banner hemat di aplikasi** (FR-12) menampilkan "segera hadir" sampai URL Play Store/App Store diisi.
- **Kuota voucher per pelanggan dihitung per nomor HP.** Saat akun dihapus, nomor di riwayat voucher ikut dianonimkan demi privasi, sehingga nomor itu bisa memakai voucher lagi. Ini pertukaran yang disengaja; bisa diubah ke hash nomor bila pemilik lebih mementingkan anti-penyalahgunaan.
- **Fonnte** dipakai sebagai penyedia WhatsApp pertama karena mudah dan murah, tetapi bukan penyedia resmi Meta. Untuk volume besar, pindah ke BSP resmi.
- **Hanya tema terang**, alasannya di DESIGN.md.
- **Ikon Lucide** sesuai brief.
- **Refund dilakukan di dashboard Midtrans**, lalu dicatat di admin. Website tidak memanggil API refund Midtrans agar uang tidak bisa keluar karena salah klik.
- **Pembersihan harian** lewat Vercel Cron pukul 03.00 WIB (paket Hobby hanya mengizinkan cron harian). Kedaluwarsa pembayaran, batas terima dan batas ambil diproses saat ada yang membuka pesanan atau antrean (lazy expiry), jadi tidak bergantung pada cron.
- **Tunai kurir dihitung per tanggal WIB** saat kurir menandai uang diterima.
- **Menu diarsipkan, bukan dihapus**, agar riwayat pesanan dan laporan tetap utuh.

## Risiko dan batasan yang diketahui

- Tanpa penyedia WhatsApp, OTP tidak sampai ke pelanggan di production.
- Polling 3 detik dari banyak tablet menambah beban database; untuk satu outlet masih kecil. Bila outlet bertambah, pertimbangkan Server-Sent Events.
- Bunyi antrean butuh satu ketukan "Aktifkan suara" setiap panel dibuka (aturan browser). Layar dijaga tetap menyala lewat Wake Lock bila browser mendukung.
- Belum ada pengujian ke Midtrans sandbox sungguhan dan belum ada smoke test production (Fase 11).

## Langkah berikut yang disarankan

1. Isi kunci Midtrans sandbox, lalu jalankan smoke test pembayaran di production.
2. Aplikasi mobile Sarifa: voucher `appOnly`, subsidi ongkir, dan kanal `APP` sudah ada di data dan aturan harga.
3. Poin dan tingkatan member.
4. Pengiriman ekspedisi untuk menu kemasan (`shippableByCourier`, `shelfLifeHours` sudah tersedia).
