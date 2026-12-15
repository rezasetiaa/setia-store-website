# SETIA STORE — Website & Sistem Toko

Website toko online SETIA STORE, lengkap dengan dashboard admin, dashboard customer, dan laporan otomatis.
Tema hitam-putih. Tanpa server sendiri: cukup hosting statis (Netlify, dll.) + database Supabase.

## Isi

| Halaman | Fungsi |
|---|---|
| `index.html` | Website toko: katalog, cari & filter, detail produk, keranjang, checkout, voucher, lacak pesanan, ulasan, FAQ, kontak |
| `akun.html` | Dashboard customer: daftar/masuk/lupa password, daftar pesanan, riwayat status, unggah bukti bayar, batalkan pesanan, tulis ulasan, profil |
| `admin.html` | Dashboard admin: ringkasan, pesanan, produk & harga, kategori, voucher, ulasan, pelanggan, laporan, konten website, admin & sistem |
| `SETUP_DATABASE.sql` | Seluruh database, keamanan, dan otomatisasi (jalankan di Supabase) |
| `ADMIN_SETUP.sql` | Mendaftarkan akun admin |
| `config.js` | Alamat & publishable key Supabase |

## Yang berjalan otomatis

- **Harga, ongkir, diskon, dan total dihitung di server**, bukan di browser, sehingga harga tidak bisa dimanipulasi customer.
- **Stok** berkurang saat pesanan dibuat dan kembali saat pesanan dibatalkan. Produk yang stoknya habis otomatis tidak bisa dipesan.
- **Riwayat status** setiap pesanan tercatat otomatis: siapa yang mengubah (customer/admin/sistem) dan kapan.
- **Laporan harian & bulanan** dibuat otomatis dan diarsipkan: tiap 30 menit lewat pg_cron, dan setiap kali dashboard admin dibuka.
- **Pembatalan otomatis** untuk pesanan yang belum dibayar setelah N jam (default 48 jam, bisa diubah atau dimatikan). Pembayaran tunai dan pesanan yang sudah mengirim bukti bayar tidak ikut dibatalkan.
- **Voucher**: kuota, masa berlaku, minimal belanja, dan batas potongan diperiksa otomatis.
- **Ulasan terverifikasi**: hanya bisa ditulis dari pesanan berstatus *Selesai*, satu ulasan per produk per pesanan.
- **Profil customer** dibuat otomatis saat mendaftar. Pesanan tamu dengan email yang sama otomatis masuk ke akun setelah email terverifikasi.
- **Notifikasi pesanan baru**: dashboard admin mengecek pesanan baru setiap 60 detik.

## Admin bisa mengganti semuanya

Menu **Konten website** mengatur: identitas toko & logo, SEO, pengumuman atas, menu navigasi, bagian hero, katalog, tentang kami,
ulasan (termasuk moderasi otomatis), FAQ, kontak & WhatsApp, footer, buka/tutup toko, minimal belanja, metode pengiriman & ongkir,
metode pembayaran & instruksinya (rekening, gambar QRIS), serta aturan otomatisasi.
Menu **Produk & harga** mengatur produk, harga (bisa langsung diketik di tabel), stok, foto, label, urutan, dan produk unggulan.

---

## Pemasangan (sekali saja)

### 1. Database
1. Buka proyek Supabase → **SQL Editor** → **New query**.
2. Tempel seluruh isi `SETUP_DATABASE.sql` → **Run**.
   - Aman untuk proyek yang sudah memakai versi lama. Data lama tidak dihapus.
   - Aman dijalankan ulang kapan saja (misalnya setelah pembaruan).
3. (Disarankan) Aktifkan **pg_cron** di **Database → Extensions**, lalu jalankan `SETUP_DATABASE.sql` sekali lagi agar jadwal otomatis terpasang.
   Tanpa pg_cron, laporan & pembatalan otomatis tetap berjalan setiap kali dashboard admin dibuka.

### 2. Akun admin
1. Supabase → **Authentication → Users → Add user**. Buat akun dengan email & password admin.
2. Salin **UUID** user tersebut, tempel ke `ADMIN_SETUP.sql`, lalu jalankan di SQL Editor.
3. Admin berikutnya bisa ditambahkan langsung dari dashboard: **Admin & sistem → Tambah admin**.

### 3. Pengaturan login customer
Supabase → **Authentication → URL Configuration**:
- **Site URL**: alamat website, misalnya `https://setiastore.netlify.app`
- **Redirect URLs**: tambahkan `https://setiastore.netlify.app/akun.html`

Tautan konfirmasi email & reset password akan diarahkan ke halaman akun.
Bila ingin customer bisa langsung masuk tanpa konfirmasi email, matikan **Confirm email** di Authentication → Providers → Email.

### 4. Konfigurasi website
`config.js` berisi Project URL dan **publishable/anon key** (Settings → API). Kunci ini memang aman berada di website publik
karena semua akses dibatasi oleh kebijakan keamanan (RLS) di database.
**Jangan pernah** memasukkan `service_role` key atau secret key payment gateway ke file mana pun di folder ini.

### 5. Online-kan
Unggah seluruh folder ke Netlify (drag & drop folder di app.netlify.com, atau hubungkan repository GitHub ini).
`netlify.toml` sudah berisi header keamanan.

### 6. Isi konten
Masuk `admin.html` → **Konten website**:
- isi **nomor WhatsApp admin** (Kontak), dipakai tombol konfirmasi pesanan;
- isi **instruksi pembayaran** (nomor rekening, atas nama) dan unggah gambar QRIS bila dipakai;
- sesuaikan ongkir, FAQ, dan teks lain.

---

## Alur pesanan

1. Customer checkout (dengan atau tanpa akun) → mendapat **nomor pesanan** + instruksi bayar + tombol WhatsApp ke admin.
2. Customer membayar. Bila punya akun, customer mengunggah bukti di halaman Akun → status bayar menjadi *Menunggu konfirmasi*.
3. Admin membuka pesanan → cek bukti → ubah status bayar ke **Dibayar** dan status pesanan (Diproses → Siap diambil/Dikirim → Selesai).
   Tombol **WhatsApp customer** sudah berisi pesan sesuai status. **Cetak nota** tersedia.
4. Setelah *Selesai*, customer bisa memberi ulasan. Admin menayangkan atau membalasnya di menu **Ulasan**.
5. Semua masuk ke **Laporan**: omzet, sudah/belum dibayar, produk terlaris, kategori, metode bayar, pelanggan teratas.
   Unduh CSV (bisa dibuka di Excel) atau **Cetak / PDF**.

Status pembayaran tetap dikonfirmasi admin. Sistem ini belum terhubung ke payment gateway otomatis (Midtrans/Xendit),
karena itu membutuhkan akun merchant dan server/Edge Function untuk memverifikasi pembayaran.

## Catatan teknis
- Pustaka Supabase disertakan di `vendor/supabase.js` (v2.120.0), jadi website tidak bergantung pada CDN pihak ketiga.
- Zona waktu laporan: WIB (Asia/Jakarta).
- Foto produk & konten disimpan di bucket `product-images` (publik). Bukti bayar di `payment-proofs` (privat: hanya pemilik & admin).
  Keduanya dibuat otomatis oleh `SETUP_DATABASE.sql`.
- Catatan internal admin disimpan di tabel terpisah (`order_notes`) yang tidak bisa dibaca customer.
