# CHANGELOG.md — TechCare E-Commerce

## [1.1.0] — 2026-12-14
### Keamanan & Logika Bisnis
- Tambah proteksi **CSV Injection** (escape awalan `=`, `+`, `-`, `@`, `\t`, `\r`) pada Export CSV Admin.
- Tambah generator **QRIS Dinamis EMVCo** (`client/src/utils/qris.js`) dengan tag `54` nominal dan `CRC-16/CCITT-FALSE`.
- Perluas automated test suite (`scripts/verify.mjs`) dari 16 menjadi **40 pengujian lulus**.
- Tambah dokumentasi `AUDIT.md`, `SECURITY.md`, dan GitHub Actions CI (`.github/workflows/ci.yml`).

### Tampilan & UX (Apple Design Language)
- Ganti seluruh `<select>` bawaan OS dengan komponen kustom `AppleSelect` (*frosted-glass* iOS) untuk mencegah pop-up Material Design Android.
- Ubah halaman **Akun** menjadi halaman penuh (`/akun`) yang bertahan saat refresh, lengkap dengan **Upload Foto Profil** (kompresi canvas) dan pemilih **Tanggal Lahir** 3 kolom.
- Perbaiki **MobileBottomNav** tombol Akun agar mengarah ke `/akun`.
- Tambah tampilan kartu responsif mobile untuk daftar **Produk**, **Kupon**, dan **Pengguna** di Dashboard Admin.
- Tambah fitur **Edit & Hapus Kupon**, tombol **Detail Pesanan** (mengarah ke `OrderDetailPage` penuh), serta **Detail Audit Log** + 4 data awal Audit Log.
- Perbaiki efek blur modal (`bg-black/35 backdrop-blur-md`), posisi toast notifikasi (`fixed top-20`), dan hapus tombol **Reset Demo** untuk rilis publik.
