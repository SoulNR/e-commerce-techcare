# HANDOFF.md — TechCare E-Commerce

Dokumen serah-terima ini disusun agar AI atau engineer mana pun dapat langsung melanjutkan pekerjaan tanpa riwayat chat sebelumnya.

---

## 1. Ringkasan Proyek TechCare
- **Bisnis:** E-Commerce perangkat IT & laptop bisnis *refurbished* Grade A+ (lulus 32 titik QC), upgrade RAM/SSD, serta jasa servis di Workshop Depok.
- **Stack:**
  - **Frontend (`client/`):** React 18, Vite 5, Tailwind CSS v3, Framer Motion, Lucide Icons, `qrcode`, `vite-plugin-pwa` (Workbox `sw-v2.js`).
  - **Backend (`server/`):** Node.js, Express.js, MySQL (`mysql2`), JWT (`jsonwebtoken`), `bcryptjs`, `multer`.
- **Dual-Mode (`VITE_API_MODE`):**
  - `static`: Berjalan 100% di browser memakai `localStorage` + data seed (`client/src/data/mock.js`).
  - `api`: Terhubung ke REST API Express + MySQL.
- **Deploy & Domain:** aaPanel / Nginx (SPA fallback ke `index.html`), domain produksi `https://techcare.lippsrv.my.id`. Repo backup: `SoulNR/e-commerce-techcare` (remote `backup`). **Jangan menyentuh remote `origin` (`revalip/e-commerce-techcare`).**

---

## 2. Aturan Tetap (Wajib Dipatuhi)
1. **Tanpa fitur dummy/palsu:** Semua fitur harus bekerja nyata atau diberi label jujur `"Simulasi"` / `"Mode demo"`.
2. **Desain Monokrom Apple-Style:**
   - Warna: `#F5F5F7` (background), `#FFFFFF` (card), `#1D1D1F` (teks utama), `#6E6E73` (teks sekunder), `#0071E3` (aksen biru), `#D70015` (merah/destruktif).
   - Komponen: `AppleSelect` (`client/src/components/AppleSelect.jsx`) menggantikan semua `<select>` bawaan OS; semua modal memakai `bg-black/35 backdrop-blur-md rounded-[24px]`.
3. **Jangan klaim selesai tanpa bukti:** Setiap klaim wajib menyertakan `file:baris`, output `npm test`, `git diff --stat`, atau path screenshot yang ditinjau sendiri.
4. **Perubahan minimal & satu tugas per langkah:** Jangan merusak mode `static` maupun `api`.
5. **Dilarang zip/commit/push** sebelum user memerintahkan secara eksplisit.

---

## 3. Status Per Area (Dengan Bukti)
- **Frontend (`client/`):**
  - `npm run build --prefix client`: Exit code `0` (`dist/sw-v2.js`, 75 entries precached).
  - `npm run lint --prefix client`: Exit code `0` (`0 errors`, `32 warnings`).
  - `AccountModal.jsx`: Halaman penuh `/akun` (bertahan saat refresh, `App.jsx:46,74,335`), bottom sheet tanggal lahir (`AccountModal.jsx:218-276`), upload avatar terkompresi, `pb-[calc(64px+env(safe-area-inset-bottom)+24px)]`.
  - `OrderDetailPage.jsx`: Countdown berhenti & form unggah diganti kartu **Menunggu verifikasi admin** + **Ganti bukti** (`hasPaymentProof`, `showUploadForm`, `replacingProof`).
  - `QcCertificatePage.jsx` (`/qc/:serial`): Sertifikat QC 32 titik + QR verifikasi (`qrcode`) + Cetak PDF.
  - `ServiceBookingPage.jsx` (`/servis`): Booking servis Workshop Depok (cegah double-booking) + cek tiket.
  - `CheckoutPage.jsx`: QRIS dinamis (`buildDynamicQris` dari `VITE_QRIS_STATIC`) & rekening bank dari `VITE_BANK_NAME`/`VITE_BANK_ACCOUNT`/`VITE_BANK_HOLDER`.
- **Backend (`server/`):**
  - `server/src/index.js`: `securityHeaders`, CORS whitelist, limit `1mb`, `/api/health`, `unhandledRejection`, graceful shutdown.
  - `server/src/controllers/orderController.js`: Kalkulasi ulang total/ongkir/diskon di server, transaksi + `UPDATE ... WHERE id = ? AND stock >= ?` (`affectedRows === 0` rollback), `verifyImageMagicBytes` (`:402`).
  - `server/tests/api.test.js`: **8/8** test Supertest lulus (termasuk simulasi `affectedRows=0` tanpa MySQL).
- **Keamanan & Test:**
  - `npm test` (`scripts/verify.mjs`): **54/54** pengujian lulus (meng-import langsung `client/src/utils/qris.js`, `format.js`, `security.js`, `qcCertificates.js`, `serviceBooking.js`, `mock.js`, dan `server/src/middleware/security.js`).
  - Playwright UI (`scripts/audit-ui.mjs`): **45/45** viewport/rute (`360/390/768/1280/1920px`) `Overflow detected: 0`.
  - Lighthouse Mobile (`lighthouse-mobile.json`): Performance **89**, Accessibility **91**, Best Practices **100**, SEO **92**.
- **Dokumen:** `AUDIT.md`, `SECURITY.md`, `CHANGELOG.md`, `.github/workflows/ci.yml`.

---

## 4. Daftar Tugas Tersisa (Berurutan Prioritas)
1. **QRIS `VITE_QRIS_STATIC`:** User mengisi payload QRIS asli di `client/.env` (`VITE_QRIS_STATIC=000201...`), lalu verifikasi QR & tombol Unduh QRIS PNG di `CheckoutPage.jsx`.
2. **Container Desktop:** Samakan `max-width` dan padding horizontal antara `Navbar`, konten halaman, dan `Footer`.
3. **Detail Pesanan ala TikTok Shop:** Sticky action bar (*Beli lagi*, *Tulis ulasan* setelah selesai), batas klaim garansi + tombol *Ajukan klaim*, *Hubungi penjual* (`wa.me`), halaman Bukti, dan masking HP di alamat.
4. **ESLint Warnings:** Bersihkan 32 warning (`no-unused-vars` & `react-hooks/exhaustive-deps`) tanpa `eslint-disable`.
5. **Admin Booking Servis & Tautan QC:** Tambah tab/seksi ubah status tiket servis di `AdminDashboard.jsx` dan tautan sertifikat QC dari `ProductDetailPage.jsx` & `OrderDetailPage.jsx`.
6. **Lighthouse Mobile Performance >= 90:** Optimasi aset/lazy loading agar skor Performance mobile naik dari 89 ke >= 90.

---

## 5. Cara Menjalankan
- **Install:** `npm install --prefix client` dan `npm install --prefix server`
- **Dev:** `npm run dev` (frontend) | `npm run server` (backend)
- **Test:** `npm test` (54 unit/integrasi) | `node server/tests/api.test.js` (8 Supertest)
- **Lint:** `npm run lint --prefix client`
- **Build:** `npm run build --prefix client`
- **Playwright:** `node scripts/audit-ui.mjs` | `node scripts/shot.mjs after`
- **Lighthouse:** `npx lighthouse http://127.0.0.1:4173 --output=json --output-path=./lighthouse-mobile.json --chrome-flags="--headless --no-sandbox"`

---

## 6. Pelajaran Penting
- Agen sebelumnya pernah mengklaim selesai tanpa bukti konkret. **Semua klaim perbaikan wajib diverifikasi dengan kode asli (`file:baris`), test yang meng-import fungsi asli, serta screenshot Playwright yang ditinjau langsung.**
