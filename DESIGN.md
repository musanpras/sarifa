# Desain Sarifa Web

## Bacaan awal

Sarifa adalah kedai makan dan minum 24 jam di kompleks perumahan Pekanbaru. Pelanggannya tetangga dan pekerja sekitar yang memesan dari HP, sering satu tangan, kadang di jalan, kadang tengah malam. Staf memakai tablet atau HP di dapur yang ramai. Jadi antarmuka harus cepat dibaca, besar untuk jari, dan terasa seperti kedai lokal yang rapi, bukan aplikasi startup generik.

Arah yang dipilih: **kertas nota dan cabai**. Latar krem seperti kertas struk, tinta cokelat tua, satu warna merah cabai untuk aksi utama. Motif identitasnya adalah **sobekan tiket** (garis perforasi dan kode pesanan bergaya nomor antrean), karena momen paling penting bagi pelanggan adalah "nomor pesanan saya".

## Tiga dial

| Dial | Nilai | Artinya di sini |
| --- | --- | --- |
| Energi | 2 dari 5 | Tenang. Satu warna aksen kuat, sisanya netral hangat. Tidak ada gradien, kaca buram, atau ilustrasi dekoratif. |
| Ritme | 2 dari 5 | Satu kolom di HP, kartu dan daftar sederhana. Kepadatan naik hanya di panel staf, di mana informasi lebih penting daripada ruang kosong. |
| Gerak | 1 dari 5 | Hampir diam. Hanya transisi warna tombol dan drawer bawaan. `prefers-reduced-motion` dihormati. Status berubah lewat teks, bukan animasi. |

## Palet

| Token | Hex | Alasan |
| --- | --- | --- |
| `--background` | `#fbf7f1` | krem kertas nota; lebih lembut dari putih di layar HP murah yang terang |
| `--paper-deep` | `#f3ece1` | lapisan kedua (tab, chip, latar sekunder) |
| `--foreground` | `#211a16` | tinta cokelat hampir hitam, kontras tinggi di atas krem |
| `--primary` (brand) | `#b23a1e` | merah cabai, satu-satunya warna aksi utama. Bisa diganti lewat `NEXT_PUBLIC_BRAND_COLOR` setelah pemilik menentukan warna brand |
| `--kunyit` / `--kunyit-soft` | `#e9a93a` / `#fbedd0` | kuning kunyit untuk perhatian non-bahaya: menunggu bayar, catatan, jadwal |
| `--daun` / `--daun-soft` | `#2b6a43` / `#e3f0e6` | hijau daun untuk status baik: buka, lunas, tersedia |
| `--destructive` | `#a1261a` | merah lebih gelap dari brand, hanya untuk aksi yang menghapus atau membatalkan |

Teks abu (`--muted-foreground` `#5f544b`) dipilih agar tetap di atas rasio kontras 4.5:1 terhadap latar krem.

## Huruf

- **Plus Jakarta Sans** untuk teks dan angka. Dibuat foundry Indonesia (Tokotype) untuk identitas kota Jakarta, terbaca baik di ukuran kecil, dan angkanya rapi untuk harga. Harga memakai `tabular-nums` agar kolom rupiah sejajar.
- **Fraunces** untuk judul dan angka besar. Serif lembut seperti papan menu kapur; memberi suara kedai tanpa terasa kuno.

## Keputusan yang disengaja

- **Hanya tema terang.** Pelanggan memesan di luar ruangan dan di dapur yang terang; tema krem dengan kontras tinggi lebih terbaca di bawah matahari. Tema gelap menambah biaya pemeliharaan dua palet tanpa kebutuhan nyata dari PRD. Bisa ditambahkan nanti lewat token yang sama.
- **Target sentuh minimal 44 px.** Tombol default `h-11`, tombol ikon `size-11`, baris pilihan `min-h-11`. Panel staf memakai tombol `h-12` karena dipakai dengan jari basah atau bersarung.
- **Menu tanpa foto menampilkan inisial nama**, bukan foto stok atau gambar AI. Saat pemilik mengunggah foto asli dari Admin > Menu, foto itu yang tampil.
- **Ikon Lucide** (diminta brief), dipakai hemat: hanya bila ikon mempercepat pengenalan (telepon, cetak, peta, keluar).
- **Panel staf memakai komponen native** (`<select>`, checkbox) karena paling andal di tablet murah dan mudah dioperasikan cepat.
- **Antrean outlet**: tiga kolom di tablet (Baru, Diproses, Siap & antar), tab di HP. Pesanan baru diberi bingkai merah dan bunyi berulang sampai diterima. Hitung mundur batas terima tampil di kartu dan berubah merah di menit terakhir.
- **Struk thermal** memakai huruf monospace hitam putih dan lebar 58/80 mm, terpisah dari gaya website.

## Yang menunggu pemilik

Logo asli, warna brand final, foto outlet dan foto menu. Ikon aplikasi saat ini adalah lettermark sementara "S" yang dibuat oleh `scripts/make-icons.mjs`; ganti dengan logo asli lalu jalankan ulang skrip itu.
