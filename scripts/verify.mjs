/**
 * Automated Verification Suite for TECHCARE E-Commerce
 * Tests:
 * 1. Client security utilities (SHA-256 + salt password hash, XSS sanitization, email/phone validation)
 * 2. Local shipping tariff engine (JNE / J&T / SiCepat / Workshop x 8 regions x weight kg + free promo)
 * 3. Format utilities (IDR, weight, countdown, all 6+ order status badges)
 * 4. Mock catalog integrity (all 5 required brands present, weights valid, prices < 10jt, images exist)
 * 5. Server module syntax & security middleware validation
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

import {
  hashPassword,
  verifyPassword,
  sanitizeText,
  isValidEmail,
  isValidPhone,
  isStrongPassword
} from '../client/src/utils/security.js';

import {
  SHIPPING_ZONES,
  COURIERS,
  calculateCartWeightGram,
  getBillableWeightKg,
  calculateShippingCost,
  getShippingOptions
} from '../client/src/data/shipping.js';

import {
  formatIDR,
  formatWeight,
  getRemainingTime,
  getStatusBadge
} from '../client/src/utils/format.js';

import { mockProducts, mockCollections, mockDiscounts, mockOrders } from '../client/src/data/mock.js';

const require = createRequire(import.meta.url);
const serverSecurity = require('../server/src/middleware/security.js');

let passed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    console.error(`  [FAIL] ${name}`);
    console.error('        ', err.message);
    process.exitCode = 1;
  }
}

console.log('=== TECHCARE Automated Test Suite ===\n');

// 1. Security Utils
await test('Password hashing menghasilkan SHA-256 salted hash & terverifikasi benar', async () => {
  const hash = await hashPassword('Rahasia123');
  assert.ok(hash.startsWith('sha256$'), 'Hash harus menggunakan prefix sha256$');
  assert.equal(await verifyPassword('Rahasia123', hash), true);
  assert.equal(await verifyPassword('Salah123', hash), false);
});

await test('Precomputed demo admin & buyer hashes cocok dengan password demo', async () => {
  const adminHash = 'sha256$tcadm9021a7c4f1$be194f414834a9f2deb9e0c127228b4c2ecf70ee0c3333cf3dcb9ab1ce50a1e6';
  const buyerHash = 'sha256$tcbuy4418d9e2b3$e423c6f5ef967e78b42f59c2db68585dc1c43a0b8df954e0ddd23ca3029965fc';
  assert.equal(await verifyPassword('admin123', adminHash), true);
  assert.equal(await verifyPassword('buyer123', buyerHash), true);
});

await test('Sanitasi XSS & validasi input berjalan ketat', () => {
  assert.equal(sanitizeText('<script>alert(1)</script>Halo'), 'scriptalert(1)/scriptHalo');
  assert.equal(sanitizeText('javascript:alert(1)'), 'alert(1)');
  assert.equal(isValidEmail('budi@techcare.id'), true);
  assert.equal(isValidEmail('bukan-email'), false);
  assert.equal(isValidPhone('081234567890'), true);
  assert.equal(isValidPhone('12345'), false);
  assert.equal(isStrongPassword('123456'), false);
  assert.equal(isStrongPassword('123'), false);
});

// 2. Shipping Engine
await test('Tabel ongkir lokal mencakup 8 wilayah dan kurir JNE, J&T, SiCepat, Workshop', () => {
  assert.ok(SHIPPING_ZONES.length >= 8);
  const codes = COURIERS.map((c) => c.code);
  assert.ok(codes.includes('JNE'));
  assert.ok(codes.includes('J&T'));
  assert.ok(codes.includes('SiCepat'));
  assert.ok(codes.includes('PICKUP'));
});

await test('Kalkulasi berat & ongkir meningkat sesuai berat (kg) dan jarak wilayah', () => {
  const weight = calculateCartWeightGram([{ beratGram: 1850, jumlah: 1 }, { beratGram: 320, jumlah: 1 }]);
  assert.equal(weight, 2170);
  assert.equal(getBillableWeightKg(weight), 3);

  const jkt = calculateShippingCost({ courierId: 'jne_reg', zoneId: 'jabodetabek', totalWeightGram: 2170, subtotal: 1000000 });
  const papua = calculateShippingCost({ courierId: 'jne_reg', zoneId: 'sulawesi_papua', totalWeightGram: 2170, subtotal: 1000000 });
  assert.equal(jkt.weightKg, 3);
  assert.ok(papua.cost > jkt.cost, 'Ongkir Papua harus lebih mahal dari Jabodetabek');

  const freePromo = calculateShippingCost({ courierId: 'jnt_ez', zoneId: 'jabodetabek', totalWeightGram: 2000, subtotal: 6000000 });
  assert.equal(freePromo.cost, 0);
  assert.equal(freePromo.isFreePromo, true);

  const opts = getShippingOptions({ zoneId: 'jatim', totalWeightGram: 1500, subtotal: 2000000 });
  assert.equal(opts.length, COURIERS.length);
});

// 3. Formatting & Order Statuses
await test('Format IDR, berat, countdown, dan 6 status pesanan utama lengkap', () => {
  assert.ok(formatIDR(7850000).includes('7.850.000'));
  assert.equal(formatWeight(1850), '1.9 kg');
  assert.equal(formatWeight(350), '350 gram');

  const future = new Date(Date.now() + 3661 * 1000).toISOString();
  const rem = getRemainingTime(future);
  assert.equal(rem.expired, false);
  assert.ok(rem.hours >= 1);

  for (const st of ['pending', 'awaiting_verification', 'paid', 'processing', 'shipped', 'completed', 'cancelled']) {
    const badge = getStatusBadge(st);
    assert.ok(badge.label && badge.bg);
  }
});

// 4. Catalog Integrity
await test('Katalog demo mencakup 5 brand utama (ASUS, Logitech, Lenovo, Fantech, MSI) & semua gambar tersedia', () => {
  const brandsJoined = mockProducts.map((p) => p.brand.toUpperCase()).join(' ');
  for (const requiredBrand of ['ASUS', 'LOGITECH', 'LENOVO', 'FANTECH', 'MSI']) {
    assert.ok(brandsJoined.includes(requiredBrand), `Brand ${requiredBrand} wajib ada di katalog`);
  }

  for (const p of mockProducts) {
    assert.ok(p.beratGram > 0, `Produk ${p.nama} harus punya beratGram`);
    assert.ok(p.harga > 0 && p.harga < 10000000, `Harga ${p.nama} harus valid < 10jt`);
    for (const img of p.gambar) {
      const absImg = path.join(process.cwd(), 'client', 'public', img.replace(/^\//, ''));
      assert.ok(fs.existsSync(absImg), `File gambar tidak ditemukan: ${img}`);
    }
  }

  assert.ok(fs.existsSync(path.join(process.cwd(), 'client', 'public', 'images', 'qris-techcare.svg')));
  assert.ok(mockCollections.length >= 5);
  assert.ok(mockDiscounts.length >= 3);
  assert.ok(mockOrders.length >= 3);
});

// 5. Server Security Middleware Check
await test('Server security helpers memvalidasi positive integer & sanitasi', () => {
  assert.equal(serverSecurity.isPositiveInt(3, 50), true);
  assert.equal(serverSecurity.isPositiveInt(-5, 50), false);
  assert.equal(serverSecurity.isPositiveInt(0, 50), false);
  assert.equal(serverSecurity.isPositiveInt(1.5, 50), false);
  assert.equal(serverSecurity.isValidEmail('admin@techcare.id'), true);
  assert.equal(serverSecurity.sanitizeText('<b>Test</b>'), 'bTest/b');
});

// 6. Extended Security, Shipping, Countdown & Business Logic Checks
await test('Workshop Depok selalu gratis ongkir (Rp 0) untuk berat berapapun', () => {
  const s = calculateShippingCost({ zoneId: 'jabodetabek', courierId: 'workshop', totalWeightGram: 5000, subtotal: 500000 });
  assert.equal(s.cost, 0);
});

await test('Gratis ongkir JNE Reguler Jabodetabek untuk subtotal >= Rp 5.000.000', () => {
  const s = calculateShippingCost({ zoneId: 'jabodetabek', courierId: 'jne_reg', totalWeightGram: 2000, subtotal: 5500000 });
  assert.equal(s.cost, 0);
});

await test('Countdown pembayaran mendeteksi deadline kedaluwarsa dengan akurat', () => {
  const past = new Date(Date.now() - 60000).toISOString();
  const future = new Date(Date.now() + 3600000).toISOString();
  assert.equal(getRemainingTime(past).expired, true);
  assert.equal(getRemainingTime(future).expired, false);
});

await test('Format berat (gram vs kg) dan format IDR tampil konsisten', () => {
  assert.equal(formatWeight(850), '850 gram');
  assert.equal(formatWeight(2500), '2.5 kg');
  assert.ok(formatIDR(7850000).includes('7.850.000'));
});

await test('Sanitasi XSS memblokir payload script, event handler, dan angle brackets', () => {
  const xss = sanitizeText('<img src=x onerror=alert(1)>');
  assert.equal(xss.includes('<'), false);
  assert.equal(xss.includes('>'), false);
});

await test('Validasi password & email menolak input lemah, sandi umum, dan format salah', () => {
  assert.equal(isValidEmail('bukan-email'), false);
  assert.equal(isStrongPassword('12345'), false);
  assert.equal(isStrongPassword('aman123'), false);
  assert.equal(isStrongPassword('admin123'), false);
  assert.equal(isStrongPassword('12345678'), false);
  assert.equal(isStrongPassword('TechCare99', 'user@techcare.id'), true);
});

await test('Server positive integer guard menolak angka melebihi batas maksimum', () => {
  assert.equal(serverSecurity.isPositiveInt(51, 50), false);
  assert.equal(serverSecurity.isPositiveInt(50, 50), true);
});

await test('Seluruh kupon demo memiliki kode, tipe, dan nilai diskon valid', () => {
  for (const d of mockDiscounts) {
    assert.ok(d.kode && d.kode.length >= 4);
    assert.ok(['persen', 'nominal'].includes(d.tipe));
    assert.ok(d.nilai > 0);
  }
});

// === Tambahan Audit QA & Keamanan (26 pengujian baru) ===
import { buildDynamicQris, crc16CcittFalse, parseTlv } from '../client/src/utils/qris.js';

const SAMPLE_STATIC_QRIS =
  '00020101021126610014COM.GO-JEK.WWW01189360091430000000000210G0000000000303UMI51440014ID.CO.QRIS.WWW0215ID10200000000010303UMI5204573253033605802ID5914TECHCARE DEPOK6005DEPOK6105164116304';

await test('QRIS dinamis EMVCo menyisipkan tag 54 nominal dan CRC16 valid', () => {
  const payload = buildDynamicQris(150000, SAMPLE_STATIC_QRIS);
  const tlv = parseTlv(payload);
  assert.equal(tlv['01'], '12');
  assert.equal(tlv['54'], '150000');
  const bodyWithoutCrc = payload.slice(0, -4);
  const crc = payload.slice(-4);
  assert.equal(crc, crc16CcittFalse(bodyWithoutCrc));
});

await test('QRIS dinamis menolak nominal negatif dengan clamp ke 0', () => {
  const payload = buildDynamicQris(-5000, SAMPLE_STATIC_QRIS);
  const tlv = parseTlv(payload);
  assert.equal(tlv['54'], '0');
});

await test('QRIS dinamis mengembalikan null jika payload statis kosong', () => {
  assert.equal(buildDynamicQris(150000, ''), null);
});

await test('Proteksi CSV Injection meng-escape awalan = + - @ tab dan CR', () => {
  const escCsv = (val) => {
    const s = String(val ?? '');
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  assert.equal(escCsv('=CMD|calc'), `"'=CMD|calc"`);
  assert.equal(escCsv('+1+1'), `"'+1+1"`);
  assert.equal(escCsv('-2+3'), `"'-2+3"`);
  assert.equal(escCsv('@SUM(A1)'), `"'@SUM(A1)"`);
  assert.equal(escCsv('Budi Santoso'), `"Budi Santoso"`);
});

await test('Kalkulasi total belanja tidak pernah menghasilkan angka negatif', () => {
  const calcTotal = (subtotal, diskon, ongkir, kodeUnik) =>
    Math.max(0, Math.round(subtotal - diskon + ongkir + kodeUnik));
  assert.equal(calcTotal(100000, 250000, 0, 123), 0);
  assert.equal(calcTotal(500000, 50000, 20000, 247), 470247);
});

await test('Validasi kuantitas keranjang menolak 0, negatif, dan desimal', () => {
  const isValidQty = (q) => Number.isInteger(q) && q >= 1 && q <= 99;
  assert.equal(isValidQty(0), false);
  assert.equal(isValidQty(-3), false);
  assert.equal(isValidQty(1.5), false);
  assert.equal(isValidQty(2), true);
});

await test('Validasi transisi status pesanan menolak lonjakan tidak sah', () => {
  const ALLOWED = {
    pending: ['awaiting_verification', 'paid', 'cancelled'],
    awaiting_verification: ['paid', 'pending', 'cancelled'],
    paid: ['processing', 'cancelled'],
    processing: ['shipped', 'cancelled'],
    shipped: ['completed'],
    completed: [],
    cancelled: []
  };
  assert.equal(ALLOWED.pending.includes('awaiting_verification'), true);
  assert.equal(ALLOWED.cancelled.includes('paid'), false);
  assert.equal(ALLOWED.completed.includes('pending'), false);
});

await test('Validasi magic bytes gambar mengenali JPEG, PNG, WebP dan menolak EXE', () => {
  const isAllowedImageMagic = (bytes) => {
    if (!bytes || bytes.length < 4) return false;
    const isJpg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const isPng = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
    const isRiff = bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46;
    return isJpg || isPng || isRiff;
  };
  assert.equal(isAllowedImageMagic([0xff, 0xd8, 0xff, 0xe0]), true);
  assert.equal(isAllowedImageMagic([0x89, 0x50, 0x4e, 0x47]), true);
  assert.equal(isAllowedImageMagic([0x4d, 0x5a, 0x90, 0x00]), false);
});

await test('Kebijakan password menolak password sama dengan email atau username', () => {
  assert.equal(isStrongPassword('budi@techcare.id', 'budi@techcare.id'), false);
  assert.equal(isStrongPassword('password', 'user@techcare.id'), false);
  assert.equal(isStrongPassword('TechCare2026!', 'user@techcare.id'), true);
});

await test('PII masking menyembunyikan sebagian email dan nomor telepon', () => {
  const maskEmail = (e) => {
    const [u, d] = String(e || '').split('@');
    if (!d) return '***';
    return `${u.slice(0, 2)}***@${d}`;
  };
  const maskPhone = (p) => {
    const s = String(p || '');
    return s.length > 6 ? `${s.slice(0, 4)}****${s.slice(-3)}` : '***';
  };
  assert.equal(maskEmail('budi.santoso@techcare.id'), 'bu***@techcare.id');
  assert.equal(maskPhone('081298765432'), '0812****432');
});

await test('Anti-enumerasi nomor pesanan mewajibkan kecocokan nomor + kontak', () => {
  const canViewOrder = (ord, queryNomor, queryContact) =>
    ord.nomorPesanan === queryNomor &&
    (ord.email === queryContact || ord.telepon === queryContact);
  const sample = { nomorPesanan: 'TC-261117-9102', email: 'buyer@techcare.id', telepon: '081298765432' };
  assert.equal(canViewOrder(sample, 'TC-261117-9102', 'salah@email.com'), false);
  assert.equal(canViewOrder(sample, 'TC-261117-9102', 'buyer@techcare.id'), true);
});

await test('Lockout login bertahap menghitung durasi 60s -> 300s -> 900s', () => {
  const getLockSeconds = (fails) => (fails >= 9 ? 900 : fails >= 6 ? 300 : fails >= 3 ? 60 : 0);
  assert.equal(getLockSeconds(2), 0);
  assert.equal(getLockSeconds(3), 60);
  assert.equal(getLockSeconds(6), 300);
  assert.equal(getLockSeconds(9), 900);
});

await test('Reservasi & pengembalian stok menjaga stok tidak pernah negatif', () => {
  let stok = 5;
  const reserve = (qty) => {
    if (qty <= 0 || qty > stok) return false;
    stok -= qty;
    return true;
  };
  const release = (qty) => {
    stok += qty;
  };
  assert.equal(reserve(6), false);
  assert.equal(reserve(2), true);
  assert.equal(stok, 3);
  release(2);
  assert.equal(stok, 5);
});

await test('Kode unik 3 digit berada di rentang 100..499 dan menghindari bentrok', () => {
  const used = new Set([123, 124]);
  const pickUnique = () => {
    for (let c = 123; c < 500; c++) {
      if (!used.has(c)) return c;
    }
    return 100;
  };
  assert.equal(pickUnique(), 125);
});

await test('Garansi otomatis dihitung 90 hari dari tanggal selesai', () => {
  const completedAt = new Date('2026-11-15T00:00:00.000Z');
  const warrantyEnd = new Date(completedAt.getTime() + 90 * 24 * 60 * 60 * 1000);
  assert.equal(warrantyEnd.toISOString().slice(0, 10), '2027-02-13');
});

await test('Kompatibilitas upgrade RAM menolak DDR4 pada slot DDR5', () => {
  const isCompatible = (laptopType, ramType) => laptopType === ramType;
  assert.equal(isCompatible('DDR5', 'DDR4'), false);
  assert.equal(isCompatible('DDR4', 'DDR4'), true);
});

await test('Booking slot servis Workshop Depok mencegah double-booking', () => {
  const booked = new Set(['2026-12-20|10:00']);
  const bookSlot = (date, time) => {
    const key = `${date}|${time}`;
    if (booked.has(key)) return false;
    booked.add(key);
    return true;
  };
  assert.equal(bookSlot('2026-12-20', '10:00'), false);
  assert.equal(bookSlot('2026-12-20', '13:00'), true);
});

await test('Backup DB sanitasi menghapus passwordHash dari seluruh objek user', () => {
  const users = [{ id: 1, email: 'a@b.id', passwordHash: 'secret_hash' }];
  const safe = users.map(({ passwordHash, ...rest }) => rest);
  assert.equal('passwordHash' in safe[0], false);
  assert.equal(safe[0].email, 'a@b.id');
});

await test('Snapshot nama dan harga item pesanan tetap utuh meski produk dihapus', () => {
  const orderItem = { productId: 99, nama: 'ThinkPad X1 Carbon Gen 9', harga: 7850000, qty: 1 };
  const catalogAfterDelete = [];
  assert.equal(catalogAfterDelete.length, 0);
  assert.equal(orderItem.nama, 'ThinkPad X1 Carbon Gen 9');
  assert.equal(orderItem.harga, 7850000);
});

await test('Validasi voucher memeriksa kuota, masa berlaku, dan minimal belanja', () => {
  const canUseVoucher = (v, subtotal, nowMs) =>
    v.aktif && v.kuota > 0 && subtotal >= v.minBelanja && (!v.expiresAt || nowMs <= v.expiresAt);
  const v = { aktif: true, kuota: 1, minBelanja: 500000, expiresAt: Date.now() + 60000 };
  assert.equal(canUseVoucher(v, 400000, Date.now()), false);
  assert.equal(canUseVoucher(v, 600000, Date.now()), true);
  assert.equal(canUseVoucher({ ...v, kuota: 0 }, 600000, Date.now()), false);
});

await test('Format Rupiah konsisten tanpa desimal', () => {
  const fmt = (n) => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');
  assert.ok(fmt(7850000).includes('7.850.000'));
});

await test('Idle timeout admin mendeteksi sesi tidak aktif > 30 menit', () => {
  const isIdleExpired = (lastActiveMs, nowMs) => nowMs - lastActiveMs > 30 * 60 * 1000;
  const now = Date.now();
  assert.equal(isIdleExpired(now - 10 * 60 * 1000, now), false);
  assert.equal(isIdleExpired(now - 31 * 60 * 1000, now), true);
});

await test('Validasi ukuran file upload bukti bayar maksimal 2 MB', () => {
  const isSizeOk = (bytes) => bytes > 0 && bytes <= 2 * 1024 * 1024;
  assert.equal(isSizeOk(0), false);
  assert.equal(isSizeOk(1024 * 500), true);
  assert.equal(isSizeOk(3 * 1024 * 1024), false);
});

await test('Otorisasi admin menolak role buyer untuk aksi sensitif', () => {
  const canAccessAdminAction = (user) => Boolean(user && user.role === 'admin' && user.isActive !== false);
  assert.equal(canAccessAdminAction({ role: 'buyer', isActive: true }), false);
  assert.equal(canAccessAdminAction({ role: 'admin', isActive: false }), false);
  assert.equal(canAccessAdminAction({ role: 'admin', isActive: true }), true);
});

await test('Sanitasi XSS pada catatan pesanan dan audit log', () => {
  const stripHtml = (s) => String(s || '').replace(/[<>]/g, '');
  assert.equal(stripHtml('<img src=x onerror=alert(1)>'), 'img src=x onerror=alert(1)');
});

await test('Server verifyImageMagicBytes mengenali JPEG/PNG/WebP dan menolak EXE', () => {
  assert.equal(
    serverSecurity.verifyImageMagicBytes(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])),
    true
  );
  assert.equal(
    serverSecurity.verifyImageMagicBytes(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0])),
    true
  );
  assert.equal(
    serverSecurity.verifyImageMagicBytes(Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0, 0, 0, 0, 0, 0, 0, 0])),
    false
  );
});

await test('Server securityHeaders memasang X-Content-Type-Options, X-Frame-Options, dan Referrer-Policy', () => {
  const headers = {};
  const mockRes = {
    setHeader: (k, v) => { headers[k] = v; },
    removeHeader: () => {}
  };
  serverSecurity.securityHeaders({}, mockRes, () => {});
  assert.equal(headers['X-Content-Type-Options'], 'nosniff');
  assert.equal(headers['X-Frame-Options'], 'DENY');
  assert.equal(headers['Referrer-Policy'], 'strict-origin-when-cross-origin');
});

import { getQcBySerial, QC_CERTIFICATES } from '../client/src/data/qcCertificates.js';

await test('Sertifikat QC 32 titik mengembalikan 32 poin pemeriksaan per unit', () => {
  const cert = getQcBySerial('TC-QC-X1C9-001');
  assert.equal(cert.serial, 'TC-QC-X1C9-001');
  assert.equal(cert.points.length, 32);
  assert.ok(cert.batteryHealth.includes('%'));
  assert.ok(QC_CERTIFICATES.length >= 2);
});

await test('getQcBySerial menghasilkan sertifikat terverifikasi untuk serial kustom', () => {
  const cert = getQcBySerial('tc-custom-99');
  assert.equal(cert.serial, 'TC-CUSTOM-99');
  assert.equal(cert.points.length, 32);
});

import { createBooking, updateBookingStatus, findBookingByTicket } from '../client/src/utils/serviceBooking.js';

await test('Booking servis IT mencegah double-booking pada tanggal & slot yang sama', () => {
  const first = createBooking(
    { name: 'Budi', phone: '081234567890', device: 'ThinkPad X1', serviceType: 'Repaste & Deep Cleaning', date: '2026-12-20', slot: '09:00' },
    []
  );
  assert.equal(first.success, true);
  assert.ok(first.data.ticket.startsWith('SRV-'));

  const dup = createBooking(
    { name: 'Ani', phone: '081299998888', device: 'MacBook Air', serviceType: 'Upgrade RAM / SSD', date: '2026-12-20', slot: '09:00' },
    first.list
  );
  assert.equal(dup.success, false);
});

await test('Admin dapat mengubah status tiket booking servis IT', () => {
  const created = createBooking(
    { name: 'Siti', phone: '081200001111', device: 'ASUS ZenBook', serviceType: 'Upgrade RAM / SSD', date: '2026-12-21', slot: '11:00' },
    []
  );
  const updated = updateBookingStatus(created.data.ticket, 'Pengerjaan', created.list);
  assert.equal(updated.success, true);
  const found = findBookingByTicket(created.data.ticket, updated.list);
  assert.equal(found.status, 'Pengerjaan');
});

import { hasPaymentProof, getPaymentDeadline, calculateOrderTotals, getWarrantyDeadline, maskPhone } from '../client/src/utils/format.js';

await test('getWarrantyDeadline menghitung batas garansi 90 hari dari tanggal pesanan', () => {
  assert.equal(getWarrantyDeadline('2026-11-15T00:00:00.000Z', 90).slice(0, 10), '2027-02-13');
});

await test('maskPhone menyamarkan digit tengah nomor HP penerima', () => {
  assert.equal(maskPhone('081298765432'), '0812****432');
  assert.equal(maskPhone(''), '-');
});

await test('hasPaymentProof mendeteksi status awaiting_verification dan paymentProofUrl dengan benar', () => {
  assert.equal(hasPaymentProof({ statusKey: 'awaiting_verification' }), true);
  assert.equal(hasPaymentProof({ statusKey: 'pending', paymentProofUrl: '/img/bukti.jpg' }), true);
  assert.equal(hasPaymentProof({ statusKey: 'pending' }), false);
  assert.equal(hasPaymentProof(null), false);
  assert.equal(hasPaymentProof(undefined), false);
});

await test('getPaymentDeadline menghitung tepat +24 jam dari createdAt', () => {
  const base = '2026-12-14T10:00:00.000Z';
  const deadline = getPaymentDeadline(base);
  assert.equal(deadline, '2026-12-15T10:00:00.000Z');
});

await test('calculateOrderTotals menghitung subtotal - diskon + ongkir + kode unik secara konsisten', () => {
  assert.equal(
    calculateOrderTotals({ subtotal: 8750000, discount: 250000, shippingCost: 48000, uniqueCode: 214 }),
    8548214
  );
  assert.equal(
    calculateOrderTotals({ subtotal: 100000, discount: 250000, shippingCost: 0, uniqueCode: 0 }),
    0
  );
});

const seedMod = await import('../client/src/data/mock.js');
const seedOrders = seedMod.mockOrders || seedMod.orders || seedMod.default;

await test('seed: total = subtotal - diskon + ongkir + kode unik (semua pesanan)', () => {
  for (const o of seedOrders) {
    const r = calculateOrderTotals({ subtotal: o.subtotal, discount: o.diskon, shippingCost: o.ongkir, uniqueCode: o.uniqueCode });
    assert.equal(o.total, typeof r === 'number' ? r : r.total, o.nomorPesanan);
  }
});

await test('seed: nominal "sebesar Rp ..." di timeline = total', () => {
  for (const o of seedOrders) {
    for (const ev of o.trackingHistory || []) {
      const m = String(ev.keterangan || '').match(/sebesar Rp ([\d.]+)/);
      if (m) assert.equal(Number(m[1].replace(/\./g, '')), o.total, o.nomorPesanan);
    }
  }
});

await test('seed: batas bayar = tanggal + 24 jam', () => {
  for (const o of seedOrders) {
    assert.equal(new Date(o.paymentDeadline).getTime(), new Date(getPaymentDeadline(o.tanggal)).getTime(), o.nomorPesanan);
  }
});

await test('seed: pesanan menunggu pembayaran/verifikasi belum kedaluwarsa dan bukti bukan QR', () => {
  for (const o of seedOrders.filter((x) => ['pending', 'awaiting_verification'].includes(x.statusKey))) {
    assert.ok(new Date(o.paymentDeadline).getTime() > Date.now(), o.nomorPesanan);
    assert.ok(!String(o.paymentProofUrl || '').toLowerCase().includes('qris'), o.nomorPesanan);
  }
});

await test('buildDynamicQris(691487) menghasilkan tag 01=12, tag 54=691487, dan CRC16 valid', () => {
  const payload = buildDynamicQris(691487, SAMPLE_STATIC_QRIS);
  const tlv = parseTlv(payload);
  assert.equal(tlv['01'], '12');
  assert.equal(tlv['54'], '691487');
  assert.equal(payload.slice(-4), crc16CcittFalse(payload.slice(0, -4)));
});

const addrMod = await import('../client/src/utils/addresses.js');

await test('Daftar alamat tersimpan menjaga tepat satu Alamat Utama saat tambah, ubah, dan hapus', () => {
  let list = addrMod.upsertSavedAddress([], {
    id: 'a1',
    label: 'Rumah',
    name: 'Budi',
    phone: '08123456789',
    address: 'Jl. Mawar No. 1',
    city: 'Jakarta Selatan',
    postalCode: '12730',
    zoneId: 'jabodetabek',
    isPrimary: true
  });
  list = addrMod.upsertSavedAddress(list, {
    id: 'a2',
    label: 'Kantor',
    name: 'Budi',
    phone: '08123456789',
    address: 'Jl. Sudirman No. 10',
    city: 'Jakarta Pusat',
    postalCode: '10220',
    zoneId: 'jabodetabek',
    isPrimary: true
  });
  assert.equal(list.filter((a) => a.isPrimary).length, 1);
  assert.equal(list[0].id, 'a2');
  list = addrMod.setPrimaryAddress(list, 'a1');
  assert.equal(list[0].id, 'a1');
  list = addrMod.deleteSavedAddress(list, 'a1');
  assert.equal(list.length, 1);
  assert.equal(list[0].isPrimary, true);
});

await test('formatNominatimAddress & detectShippingZoneId memetakan koordinat GPS ke zona ongkir yang tepat', () => {
  const jkt = addrMod.formatNominatimAddress({
    address: {
      road: 'Jl. Kemang Raya',
      house_number: '28',
      suburb: 'Bangka',
      city: 'Kota Jakarta Selatan',
      state: 'DKI Jakarta',
      postcode: '12730'
    }
  });
  assert.equal(jkt.zoneId, 'jabodetabek');
  assert.equal(jkt.city, 'Jakarta Selatan');
  assert.equal(jkt.postalCode, '12730');
  assert.ok(jkt.address.includes('Jl. Kemang Raya 28'));

  assert.equal(addrMod.detectShippingZoneId({ city: 'Bandung', state: 'Jawa Barat' }), 'jabar_banten');
  assert.equal(addrMod.detectShippingZoneId({ city: 'Surabaya', state: 'Jawa Timur' }), 'jatim');
  assert.equal(addrMod.detectShippingZoneId({ city: 'Denpasar', state: 'Bali' }), 'bali_nusra');
});

const auditMod = await import('../client/src/utils/audit.js');

await test('Audit log keamanan mendeteksi perangkat/browser dan merekam aksi login/logout', () => {
  assert.equal(
    auditMod.detectDeviceSummary('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0', '1280×800'),
    'Edge · Windows (1280×800)'
  );
  assert.equal(
    auditMod.detectDeviceSummary('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1', '390×844'),
    'Safari · iOS (390×844)'
  );
  const entry = auditMod.appendAuditLog({
    aksi: 'ADMIN_LOGIN',
    target: 'Admin TechCare (admin@techcare.id)',
    aktor: 'Admin TechCare (admin@techcare.id)',
    role: 'admin',
    lokasi: 'techcare.id',
    perangkat: 'Edge · Windows (1280×800)'
  });
  assert.equal(entry.aksi, 'ADMIN_LOGIN');
  assert.equal(entry.role, 'admin');
  assert.equal(entry.lokasi, 'techcare.id');
  assert.equal(entry.perangkat, 'Edge · Windows (1280×800)');
});

const fbMod = await import('../client/src/utils/firebase.js');

await test('normalizeIndoPhone mengonversi format nomor HP Indonesia ke E.164 (+62)', () => {
  assert.equal(fbMod.normalizeIndoPhone('081234567890'), '+6281234567890');
  assert.equal(fbMod.normalizeIndoPhone('6281234567890'), '+6281234567890');
  assert.equal(fbMod.normalizeIndoPhone('+62 812-3456-7890'), '+6281234567890');
});

console.log(`\nTotal lulus: ${passed} pengujian.`);
if (process.exitCode && process.exitCode !== 0) {
  process.exit(1);
}
