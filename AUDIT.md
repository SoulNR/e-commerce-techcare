# AUDIT.md — TechCare E-Commerce (QA, Keamanan, Performa, SaaS & Dokumentasi)

Target standar: **OWASP ASVS L2**, **WCAG 2.2 AA**, **Core Web Vitals**, **UU PDP**.
Format: `- [ ] ID | area | masalah/fitur | file`
Status: `[ ]` belum, `[x]` selesai + bukti, `[!]` terblokir/gagal 3x + alasan.

---

## A. TAMPILAN DESKTOP & MOBILE (22 item)
- [ ] A-01 | UI | Cek overflow horizontal 360px/390px/768px/1280px/1920px semua halaman | client/src/index.css
- [ ] A-02 | UI | Tap target tombol & ikon minimal 44x44px di mobile | client/src/components/MobileBottomNav.jsx
- [ ] A-03 | UI | Input font >= 16px di mobile (cegah auto-zoom iOS Safari) | client/src/index.css
- [ ] A-04 | UI | Safe-area bottom nav (`pb-[env(safe-area-inset-bottom)]`) di iOS | client/src/components/MobileBottomNav.jsx
- [ ] A-05 | UI | Semua modal bisa di-scroll di layar kecil tanpa terpotong | client/src/pages/admin/AdminDashboard.jsx
- [ ] A-06 | UI | Keyboard mobile tidak menutupi input aktif di form | client/src/components/AccountModal.jsx
- [ ] A-07 | UI | Focus trap di dalam modal (Tab tetap di dalam modal) | client/src/components/AuthModal.jsx
- [ ] A-08 | UI | Tombol Esc menutup semua modal aktif | client/src/pages/admin/AdminDashboard.jsx
- [ ] A-09 | UI | Kontras warna teks & placeholder memenuhi WCAG AA (>= 4.5:1) | client/src/index.css
- [ ] A-10 | UI | Tidak ada teks terpotong/dempet di Katalog & Detail Produk | client/src/pages/ShopPage.jsx
- [ ] A-11 | UI | Tabel Admin di HP tampil sebagai kartu responsif (Produk, Kupon, Pengguna) | client/src/pages/admin/AdminDashboard.jsx
- [ ] A-12 | UI | Loading state rapi di semua halaman asinkron | client/src/App.jsx
- [ ] A-13 | UI | Empty state rapi di Keranjang, Pesanan, Katalog, Audit Log | client/src/pages/OrderHistoryPage.jsx
- [ ] A-14 | UI | Error state & 404 fallback rapi (bukan blank screen) | client/src/App.jsx
- [ ] A-15 | UI | Hormati `prefers-reduced-motion` untuk Framer Motion | client/src/App.jsx
- [ ] A-16 | UI | Video hero punya `poster` fallback jika autoplay gagal | client/src/pages/HomePage.jsx
- [ ] A-17 | UI | Semua `<select>` diganti `AppleSelect` (bebas pop-up Android) | client/src/components/AppleSelect.jsx
- [ ] A-18 | UI | Semua modal pakai `bg-black/35 backdrop-blur-md rounded-[24px]` | client/src/pages/admin/AdminDashboard.jsx
- [ ] A-19 | UI | Toast notifikasi selalu terlihat di tengah layar (`fixed top-20`) | client/src/pages/admin/AdminDashboard.jsx
- [ ] A-20 | UI | Halaman Akun penuh (`/akun`) bertahan saat refresh | client/src/App.jsx
- [ ] A-21 | UI | Upload foto profil & kompresi avatar di halaman Akun | client/src/components/AccountModal.jsx
- [ ] A-22 | UI | Cetak Invoice PDF rapi di kertas A4 tanpa terpotong | client/src/pages/OrderDetailPage.jsx

## B. LOGIKA & ALGORITMA BISNIS (20 item)
- [ ] B-01 | Logic | Satu fungsi tunggal kalkulasi subtotal, diskon, ongkir, kode unik, total | client/src/utils/format.js
- [ ] B-02 | Logic | Kalkulasi ulang total/ongkir/voucher saat submit pesanan | client/src/pages/CheckoutPage.jsx
- [ ] B-03 | Logic | Pembulatan Rupiah konsisten (integer `Math.round`, tidak pernah minus) | client/src/utils/format.js
- [ ] B-04 | Logic | Validasi kuota, expiry, dan minimal belanja voucher | client/src/services/api.js
- [ ] B-05 | Logic | Kembalikan kuota voucher saat pesanan dibatalkan/auto-cancel | client/src/services/api.js
- [ ] B-06 | Logic | Validasi ulang stok saat klik Buat Pesanan (cegah race 2 tab) | client/src/pages/CheckoutPage.jsx
- [ ] B-07 | Logic | Pengurangan stok tepat 1x saat dibuat & dikembalikan saat batal/expired | client/src/services/api.js
- [ ] B-08 | Logic | Cegah bentrok kode unik 3 digit antar pesanan pending | client/src/services/api.js
- [ ] B-09 | Logic | Countdown 24 jam pakai timestamp absolut (`expiresAt`), tahan refresh | client/src/utils/format.js
- [ ] B-10 | Logic | Snapshot nama/harga item di pesanan agar aman jika produk dihapus | client/src/services/api.js
- [ ] B-11 | Logic | Tolak kuantitas 0, negatif, atau desimal di keranjang & checkout | client/src/context/CartContext.jsx
- [ ] B-12 | Logic | Validasi transisi status pesanan yang sah | client/src/services/api.js
- [ ] B-13 | Logic | Sinkronisasi harga terbaru saat item keranjang masuk checkout | client/src/pages/CheckoutPage.jsx
- [ ] B-14 | Logic | Pencegahan double-submit tombol Buat Pesanan & Konfirmasi Diterima | client/src/pages/CheckoutPage.jsx
- [ ] B-15 | Logic | Penanganan error `QuotaExceededError` saat `localStorage` penuh | client/src/services/api.js
- [ ] B-16 | Logic | Hapus produk yang ada di keranjang/pesanan tidak bikin crash | client/src/context/CartContext.jsx
- [ ] B-17 | Logic | Penanganan pesanan kedaluwarsa tepat saat bukti bayar diunggah | client/src/pages/OrderDetailPage.jsx
- [ ] B-18 | Logic | Booking slot servis Workshop Depok cegah double-booking | client/src/pages/AboutPage.jsx
- [ ] B-19 | Logic | Kalkulator kompatibilitas upgrade RAM/SSD berbasis spesifikasi unit | client/src/pages/ProductDetailPage.jsx
- [ ] B-20 | Logic | Garansi otomatis dihitung dari tanggal pesanan selesai | client/src/pages/OrderDetailPage.jsx

## C. KEAMANAN STATIC & API (28 item)
- [ ] C-01 | Sec | PBKDF2 (`crypto.subtle`, 100k+ iterasi) + salt acak untuk mode static | client/src/utils/security.js
- [ ] C-02 | Sec | Kebijakan password min 8 karakter + tolak common password & email/username | client/src/utils/security.js
- [ ] C-03 | Sec | Lockout login bertahap (60d -> 5m -> 15m) | client/src/context/AuthContext.jsx
- [ ] C-04 | Sec | Pesan error login generik ("Email atau password salah") | client/src/context/AuthContext.jsx
- [ ] C-05 | Sec | Masa berlaku sesi (`expiresAt`) + idle timeout admin 30 menit | client/src/context/AuthContext.jsx
- [ ] C-06 | Sec | Logout membersihkan seluruh data sesi dari storage | client/src/context/AuthContext.jsx
- [ ] C-07 | Sec | Otorisasi role admin di SETIAP aksi admin (bukan hanya route) | client/src/services/api.js
- [ ] C-08 | Sec | Ubah role / nonaktifkan akun memutus sesi akun target | client/src/pages/admin/AdminDashboard.jsx
- [ ] C-09 | Sec | IDOR guard pada detail & lacak pesanan (cek pemilik atau admin) | client/src/pages/OrderDetailPage.jsx
- [ ] C-10 | Sec | Anti-enumerasi nomor pesanan (kombinasi nomor + email/telepon) | client/src/pages/OrderHistoryPage.jsx
- [ ] C-11 | Sec | PII masking pada pelacakan pesanan publik | client/src/utils/security.js
- [ ] C-12 | Sec | Sanitasi XSS di semua output (invoice, dashboard, audit log, catatan) | client/src/utils/security.js
- [ ] C-13 | Sec | Proteksi CSV Injection (escape awalan `=`, `+`, `-`, `@`, `\t`, `\r`) | client/src/pages/admin/AdminDashboard.jsx
- [ ] C-14 | Sec | Validasi upload bukti bayar: magic bytes (JPEG/PNG/WebP) + maks 2MB | client/src/utils/security.js
- [ ] C-15 | Sec | Re-encode gambar upload via canvas (buang EXIF/payload) + hash SHA-256 | client/src/utils/security.js
- [ ] C-16 | Sec | Deteksi bukti bayar ganda via hash SHA-256 | client/src/services/api.js
- [ ] C-17 | Sec | Backup DB `.json` tidak menyertakan `passwordHash` / token sensitif | client/src/pages/admin/AdminDashboard.jsx
- [ ] C-18 | Sec | Tidak ada kredensial/secret sensitif hardcode di repo produksi | server/.env.example
- [ ] C-19 | Sec | Service Worker tidak men-cache endpoint API sensitif | client/vite.config.js
- [ ] C-20 | Sec | Backend: security headers (`helmet` / manual headers) aktif | server/src/index.js
- [ ] C-21 | Sec | Backend: CORS whitelist berbasis `CLIENT_ORIGIN` | server/src/index.js
- [ ] C-22 | Sec | Backend: rate limiter pada login, register, track pesanan | server/src/index.js
- [ ] C-23 | Sec | Backend: validasi skema input & query SQL parameterized | server/src/routes/orders.js
- [ ] C-24 | Sec | Backend: JWT expiry + opsi httpOnly cookie | server/src/routes/auth.js
- [ ] C-25 | Sec | Backend: harga, stok, voucher dihitung ulang di server | server/src/routes/orders.js
- [ ] C-26 | Sec | Backend: file upload disimpan acak di luar web root | server/src/routes/orders.js
- [ ] C-27 | Sec | Jalankan `npm audit` (client & server) dan catat hasilnya | package.json
- [ ] C-28 | Sec | Dokumentasikan batasan inheren mode static secara jujur di `SECURITY.md` | SECURITY.md

## D. PWA, PERFORMA, AKSESIBILITAS, DEPLOY (12 item)
- [ ] D-01 | PWA | `sw-v2.js` pakai `skipWaiting` + `clientsClaim` + banner versi baru | client/vite.config.js
- [ ] D-02 | PWA | Offline fallback & banner status offline di UI | client/src/App.jsx
- [ ] D-03 | Deploy | Config Nginx aaPanel: SPA fallback `try_files` untuk rute dalam | nginx/techcare.conf
- [ ] D-04 | Deploy | Security headers Nginx: CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, HSTS | nginx/techcare.conf
- [ ] D-05 | Perf | Lazy loading route berat (`AdminDashboard`, `ProductDetailPage`) | client/src/App.jsx
- [ ] D-06 | Perf | Ukuran bundle teroptimasi (vendor chunks terpisah) | client/vite.config.js
- [ ] D-07 | Perf | Kompresi gambar produk & bukti bayar di browser | client/src/pages/admin/AdminDashboard.jsx
- [ ] D-08 | Perf | Core Web Vitals & skor Lighthouse (mobile & desktop) | AUDIT.md
- [ ] D-09 | A11y | Atribut ARIA & label form lengkap di seluruh halaman | client/src/components/Navbar.jsx
- [ ] D-10 | A11y | Navigasi keyboard penuh (Tab, Enter, Esc) | client/src/App.jsx
- [ ] D-11 | QA | Tambah automated test di `scripts/verify.mjs` hingga >= 40 test lulus | scripts/verify.mjs
- [ ] D-12 | QA | Jalankan ESLint / syntax check bersih tanpa error | client/package.json

## E. FITUR STANDAR SaaS (13 item)
- [ ] E-01 | SaaS | Riset benchmark 3 kompetitor nyata + standar OWASP ASVS/WCAG/UU PDP | README.md
- [ ] E-02 | SaaS | Sertifikat QC 32 titik per unit (nomor seri + status titik + cetak) | client/src/pages/ProductDetailPage.jsx
- [ ] E-03 | SaaS | Kompatibilitas upgrade RAM/SSD otomatis di halaman produk | client/src/pages/ProductDetailPage.jsx
- [ ] E-04 | SaaS | Garansi digital otomatis & alur klaim garansi | client/src/pages/OrderDetailPage.jsx
- [ ] E-05 | SaaS | Booking servis IT dengan slot waktu & nomor tiket | client/src/pages/AboutPage.jsx
- [ ] E-06 | SaaS | Generator QRIS dinamis EMVCo valid (tag 54 + CRC16) berlabel simulasi | client/src/utils/qris.js
- [ ] E-07 | SaaS | Bandingkan produk (maks 3) dengan sorotan spesifikasi | client/src/pages/ShopPage.jsx
- [ ] E-08 | SaaS | Ulasan pembeli terverifikasi (hanya status Selesai) | client/src/pages/ProductDetailPage.jsx
- [ ] E-09 | SaaS | Unduh data pribadi & hapus akun (kepatuhan UU PDP) | client/src/components/AccountModal.jsx
- [ ] E-10 | SaaS | Dukungan 2FA TOTP admin (mode API) | server/src/routes/auth.js
- [ ] E-11 | SaaS | Endpoint `/api/health` + structured logging di server | server/src/index.js
- [ ] E-12 | SaaS | GitHub Actions CI (`test` + `lint` + `build`) | .github/workflows/ci.yml
- [ ] E-13 | SaaS | Grafik omzet & produk terlaris di Dashboard Admin | client/src/pages/admin/AdminDashboard.jsx

## F. DOKUMEN & BUKTI (10 item)
- [ ] F-01 | Doc | `README.md` lengkap (arsitektur dual-mode, cara jalan, keterbatasan jujur) | README.md
- [ ] F-02 | Doc | `SECURITY.md` (STRIDE threat model + tabel ancaman-kontrol-bukti test) | SECURITY.md
- [ ] F-03 | Doc | Diagram ERD database (Mermaid) | README.md
- [ ] F-04 | Doc | Flowchart alur pembayaran & verifikasi (Mermaid) | README.md
- [ ] F-05 | Doc | Matriks RBAC (Admin vs Buyer vs Guest) | SECURITY.md
- [ ] F-06 | Doc | `CHANGELOG.md` riwayat rilis & perbaikan | CHANGELOG.md
- [ ] F-07 | Doc | Skenario demo 8 menit + akun uji + data seed | README.md
- [ ] F-08 | Doc | Ringkasan skor & hasil verifikasi akhir di `AUDIT.md` | AUDIT.md
- [ ] F-09 | Doc | Snippet konfigurasi Nginx aaPanel lengkap di `nginx/techcare.conf` | nginx/techcare.conf
- [ ] F-10 | Doc | Verifikasi akhir: `npm test` (>=40 lulus) + `npm run build` + `npm audit` | AUDIT.md
