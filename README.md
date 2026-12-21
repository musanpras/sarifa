# Sarifa Web

Website pemesanan makanan dan minuman Sarifa (Jl. Pelita, Komplek Wanagriya Blok H No. 4, Pekanbaru). Pelanggan bisa pickup (sekarang atau terjadwal) atau delivery oleh kurir Sarifa, lalu bayar online lewat Midtrans Snap atau bayar di tempat. Staf, kurir dan admin bekerja dari panel di aplikasi yang sama.

Status pengerjaan, keputusan dan hal yang masih menunggu pemilik ada di [PROGRESS.md](PROGRESS.md). Arah desain ada di [DESIGN.md](DESIGN.md).

## Stack

- Next.js 16 (App Router, `src/proxy.ts`), React 19, TypeScript, Tailwind CSS 4, komponen shadcn/radix
- PostgreSQL + Prisma 7 (`@prisma/adapter-pg`), Neon di produksi
- Midtrans Snap (QRIS, e-wallet, virtual account), dipanggil langsung lewat `fetch`
- WhatsApp untuk OTP dan notifikasi lewat antarmuka `MessagingProvider` (console, file, Fonnte)
- Vercel (region `sin1`), Vercel Blob untuk foto, Vercel Cron untuk pembersihan harian
- Vitest (unit + integrasi dengan Postgres), Playwright (E2E)

## Peta folder

```
src/app/(toko)/        halaman pelanggan: beranda, menu, keranjang, checkout, pesanan, akun, legal
src/app/outlet/        panel staf outlet (antrean, stok menu, cetak struk)
src/app/kurir/         panel kurir
src/app/admin/         dashboard admin (pesanan, menu, voucher, setoran, laporan, pengaturan, pengguna, audit)
src/app/api/           route handler JSON (checkout, webhook Midtrans, antrean, kurir, cron, ekspor CSV)
src/modules/           logika bisnis per domain: order, payment, voucher, pricing, auth, catalog, delivery, messaging, report, admin
src/components/        UI per area
prisma/                skema, migrasi, seed
e2e/                   test Playwright
```

Aturan inti ada di satu tempat masing-masing: mesin status pesanan di `src/modules/order/state-machine.ts`, perhitungan harga di `src/modules/pricing/calculate-pricing.ts`, aturan voucher di `src/modules/voucher/voucher-rules.ts`, matriks hak akses di `src/modules/auth/permissions.ts`.

## Menjalankan di komputer sendiri

Butuh Node 24 dan Docker.

```bash
cp .env.example .env            # isi nilainya, lihat bagian Environment
docker compose up -d            # Postgres 17 di localhost:54329 (database sarifa dan sarifa_test)
npm install                     # juga menjalankan prisma generate
npm run db:migrate              # buat tabel
npm run db:seed                 # outlet, menu CONTOH, akun admin/staf/kurir contoh
npm run dev                     # http://localhost:3000
```

Seed mencetak password sementara untuk setiap akun staf **sekali saja** di terminal. Semua akun itu wajib ganti password saat pertama masuk di `/staf/masuk`.

Tanpa kunci Midtrans, pembayaran online otomatis disembunyikan dan pelanggan hanya bisa bayar di tempat. Dengan `MESSAGING_PROVIDER=console`, kode OTP muncul di log server (hanya saat development).

## Perintah

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | server development |
| `npm run lint` / `npm run typecheck` / `npm run format:check` | pemeriksaan kode |
| `npm test` | unit test (tanpa database) |
| `npm run db:test:prepare` lalu `npm run test:coverage` | semua test termasuk integrasi Postgres, dengan batas coverage 90% untuk harga dan voucher |
| `npm run test:e2e` | Playwright: membuat ulang database `sarifa_e2e`, menjalankan dev server di port 3100 |
| `npm run build` | build produksi |

## Environment

Semua rahasia hanya di environment variable. Daftar lengkap dengan penjelasan ada di `.env.example`. Ringkasnya:

| Variabel | Wajib | Keterangan |
| --- | --- | --- |
| `APP_URL` | ya | URL publik, dipakai untuk link pelacakan dan callback Midtrans |
| `DATABASE_URL` | ya | koneksi pooled (Neon: host `-pooler`) |
| `DIRECT_URL` | ya | koneksi langsung untuk migrasi |
| `AUTH_SECRET` | ya | minimal 32 karakter acak (`openssl rand -base64 48`) |
| `CRON_SECRET` | ya di Vercel | header `Authorization: Bearer` untuk `/api/cron/cleanup` |
| `MIDTRANS_SERVER_KEY`, `MIDTRANS_CLIENT_KEY`, `MIDTRANS_IS_PRODUCTION` | untuk bayar online | dari dashboard Midtrans |
| `MESSAGING_PROVIDER`, `FONNTE_TOKEN` | untuk WhatsApp | `fonnte` di produksi |
| `OWNER_WHATSAPP` | disarankan | menerima peringatan (refund, nominal tidak cocok) |
| `NEXT_PUBLIC_WHATSAPP_CS` | disarankan | nomor CS di footer dan halaman pesanan |
| `BLOB_READ_WRITE_TOKEN` | untuk upload foto di Vercel | dari Vercel Blob |
| `NEXT_PUBLIC_BRAND_COLOR` | opsional | warna utama, default `#b23a1e` |
| `NEXT_PUBLIC_PLAY_STORE_URL`, `NEXT_PUBLIC_APP_STORE_URL` | opsional | tautan aplikasi saat sudah rilis |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_NAME`, `SEED_OUTLET_COORDS` | saat seed | admin pertama dan koordinat outlet `lat,lng` |

## Deploy ke Vercel

1. Buat project di Vercel dari repo GitHub ini. Framework terdeteksi otomatis; `vercel.json` sudah mengatur region `sin1`, build command `npm run vercel-build` (generate, migrate deploy, build) dan cron harian.
2. Buat database Neon (region Singapore). Cara termudah: Vercel > project > Storage > Create Database > Neon; integrasi itu mengisi `DATABASE_URL` dan `DATABASE_URL_UNPOOLED` otomatis, dan migrasi memakai yang unpooled. Bila membuat sendiri di Neon, isi `DATABASE_URL` (pooled) dan `DIRECT_URL` (direct). Sebaiknya Preview memakai branch Neon terpisah.
3. Isi variabel lain dari tabel di atas. Buat Blob store di tab Storage Vercel; tokennya otomatis tersedia.
4. Deploy. Migrasi berjalan saat build.
5. Jalankan seed sekali dari komputer sendiri ke database produksi:
   ```bash
   DATABASE_URL="<direct url>" DIRECT_URL="<direct url>" SEED_ADMIN_EMAIL=... SEED_OUTLET_COORDS="0.xxx,101.xxx" npm run db:seed
   ```
   Catat password sementara yang tercetak, lalu ganti saat masuk pertama.
6. Di dashboard Midtrans, set **Payment Notification URL** ke `https://<domain>/api/payments/midtrans/webhook`. Finish redirect tidak perlu diatur: setiap transaksi mengirim URL halaman pesanannya sendiri.
7. Domain sendiri: tambahkan di Vercel > Domains, lalu ubah DNS sesuai petunjuk Vercel. Perbarui `APP_URL` dan URL di Midtrans.

## Menambah admin

Super admin membuat akun baru dari **Admin > Pengguna**. Password sementara tampil sekali di layar dan wajib diganti saat masuk pertama. Untuk akun super admin pertama di database kosong, jalankan seed dengan `SEED_ADMIN_EMAIL`.

Bila semua super admin terkunci, buat super admin baru dari komputer sendiri dengan email yang **belum** terdaftar:

```bash
DATABASE_URL="<direct url>" DIRECT_URL="<direct url>" SEED_ADMIN_EMAIL=email-baru@pemilik npm run db:seed
```

Seed bersifat idempoten: outlet, menu dan akun yang sudah ada dilewati tanpa diubah, jadi hanya akun baru yang dibuat dan password sementaranya dicetak. Setelah masuk, reset password akun lama dari Admin > Pengguna.

## Backup dan restore (Neon)

- Neon menyimpan riwayat (point-in-time restore) sesuai paket. Untuk kembali ke titik tertentu: Neon Console > Branches > **Restore**, pilih waktu, lalu restore ke branch baru dan periksa dulu sebelum mengganti branch utama.
- Backup manual berkala:
  ```bash
  pg_dump "$DIRECT_URL" -Fc -f sarifa-$(date +%F).dump
  ```
- Restore ke database kosong:
  ```bash
  pg_restore --no-owner --clean --if-exists -d "$DIRECT_URL" sarifa-2026-12-14.dump
  ```

## Pindah Midtrans ke produksi

Lakukan hanya setelah akun Midtrans lolos verifikasi dan pemilik menyetujui.

1. Ambil Server Key dan Client Key **production** di dashboard Midtrans (mode Production).
2. Di Vercel (environment Production saja): ganti `MIDTRANS_SERVER_KEY`, `MIDTRANS_CLIENT_KEY`, set `MIDTRANS_IS_PRODUCTION=true`.
3. Set Notification URL di dashboard production (sama seperti langkah deploy 6).
4. Redeploy, lalu lakukan satu transaksi kecil sungguhan (QRIS) dan pastikan pesanan berubah ke "Pesanan masuk" dan tercatat di Admin > Pesanan.
5. Refund dilakukan dari dashboard Midtrans, lalu dicatat di Admin > Pesanan > detail > **Catat refund** agar pelanggan diberi tahu.

## Keamanan singkat

Sesi di cookie httpOnly (token acak, database menyimpan HMAC-nya). OTP 6 angka, berlaku 5 menit, dibatasi per nomor dan IP. Mutasi API mengecek header Origin; Server Actions dicek Next.js. CSP berbasis nonce di `src/proxy.ts`. Webhook Midtrans diverifikasi dengan signature SHA-512 dan idempoten. Setiap perubahan harga, promo, pengaturan, refund, setoran dan akun dicatat di audit log.
