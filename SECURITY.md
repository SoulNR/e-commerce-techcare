# SECURITY.md — TechCare E-Commerce

Dokumen ini menjelaskan arsitektur keamanan **TechCare**, model ancaman **STRIDE**, matriks hak akses **RBAC**, serta batasan inheren mode `static` (`localStorage`) vs mode `api` (Express + MySQL).

---

## 1. Batasan Inheren Mode Static (`VITE_API_MODE=static`)
Secara jujur kami nyatakan bahwa pada mode `static` (PWA tanpa server):
- Seluruh data katalog, pesanan, pengguna, dan sesi tersimpan di `localStorage` browser.
- Pengguna yang membuka DevTools dapat melihat atau memodifikasi `localStorage` secara lokal.
- Oleh karena itu, kontrol di mode `static` (hashing, lockout login, IDOR guard, validasi role) berfungsi sebagai **simulasi & pencegahan UX**, bukan kontrol keamanan otoritatif.
- Untuk lingkungan produksi, TechCare menggunakan mode `api` (`VITE_API_MODE=api`) dengan backend **Express.js + MySQL**, autentikasi **JWT**, validasi server-side, dan penyimpanan file upload di luar web root.

---

## 2. Threat Model (STRIDE Ringkas)

| Kategori | Ancaman | Kontrol Mitigasi | Bukti Pengujian (`scripts/verify.mjs`) |
| :--- | :--- | :--- | :--- |
| **Spoofing** | Brute-force login / password lemah | Kebijakan min. 8 karakter, tolak common password & email, lockout bertahap (60s -> 5m -> 15m), pesan error generik | Test #1, #2, #14, #24, #27 |
| **Tampering** | Manipulasi harga/total/kuantitas & CSV Injection | Kalkulasi ulang total di checkout/server, clamp non-negatif, escape awalan `= + - @ \t \r` pada CSV | Test #19, #20, #21, #35 |
| **Repudiation** | Admin mengubah status/harga tanpa jejak | **Audit Log** otomatis mencatat aktor, aksi, target, timestamp, dan ID log | `AdminDashboard.jsx` (`recordAudit`) |
| **Info Disclosure** | Kebocoran PII di lacak pesanan / Backup DB | PII masking email & telepon, anti-enumerasi nomor pesanan + kontak, Backup DB menghapus `passwordHash` | Test #25, #26, #33 |
| **Denial of Service** | Upload file raksasa / spam request | Validasi magic bytes (JPEG/PNG/WebP), batas 2 MB, kompresi canvas, rate limit API | Test #23, #38 |
| **Elevation of Privilege** | Buyer mengakses rute/aksi Admin | Role guard di setiap aksi Admin & route guard | Test #39 |

---

## 3. Matriks RBAC (Role-Based Access Control)

| Fitur / Aksi | Guest | Buyer | Admin |
| :--- | :---: | :---: | :---: |
| Lihat Katalog, Detail Produk, QC 32 Titik | ✅ | ✅ | ✅ |
| Tambah ke Keranjang & Checkout | ✅ | ✅ | ✅ |
| Lacak Pesanan (PII Masked) | ✅ (perlu nomor + kontak) | ✅ (milik sendiri) | ✅ (semua) |
| Edit Profil, Upload Avatar, Cetak Invoice PDF | ❌ | ✅ | ✅ |
| Verifikasi Bayar, Update Resi, Kelola Produk/Kupon/User | ❌ | ❌ | ✅ |
| Lihat Audit Log & Unduh Backup DB (`.json`) | ❌ | ❌ | ✅ |
