const { pool } = require('../config/db');
const { sanitizeText } = require('../middleware/security');

const SERVICE_STATUSES = ['Diterima', 'Diagnosa', 'Pengerjaan', 'Selesai', 'Dibatalkan'];

function maskPhone(phone = '') {
  const s = String(phone || '').replace(/\s+/g, '');
  if (s.length <= 6) return '***';
  return `${s.slice(0, 4)}****${s.slice(-3)}`;
}

// ============================================================================
// USER SAVED ADDRESSES (/api/auth/addresses)
// ============================================================================

exports.getAddresses = async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, label, name, phone, address, city, postal_code AS postalCode, zone_id AS zoneId, is_primary AS isPrimary FROM user_addresses WHERE user_id = ? ORDER BY is_primary DESC, id DESC',
      [req.user.id]
    );
    const formatted = rows.map((r) => ({ ...r, id: String(r.id), isPrimary: Boolean(r.isPrimary) }));
    return res.json({ success: true, addresses: formatted });
  } catch (error) {
    console.error('getAddresses error:', error);
    return res.status(500).json({ success: false, message: 'Gagal memuat daftar alamat.' });
  }
};

exports.saveAddress = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const label = sanitizeText(req.body.label || 'Rumah', 40) || 'Rumah';
    const name = sanitizeText(req.body.name || '', 150);
    const phone = sanitizeText(req.body.phone || '', 50);
    const address = sanitizeText(req.body.address || '', 500);
    const city = sanitizeText(req.body.city || '', 100);
    const postalCode = sanitizeText(req.body.postalCode || '', 20);
    const zoneId = sanitizeText(req.body.zoneId || 'jabodetabek', 50) || 'jabodetabek';

    if (!name || !phone || !address || !city) {
      return res.status(400).json({ success: false, message: 'Nama, nomor HP, alamat, dan kota wajib diisi.' });
    }

    await conn.beginTransaction();
    const [[countRow]] = await conn.query('SELECT COUNT(*) AS cnt FROM user_addresses WHERE user_id = ?', [req.user.id]);
    const makePrimary = Boolean(req.body.isPrimary) || Number(countRow.cnt) === 0;

    if (makePrimary) {
      await conn.query('UPDATE user_addresses SET is_primary = FALSE WHERE user_id = ?', [req.user.id]);
    }

    await conn.query(
      'INSERT INTO user_addresses (user_id, label, name, phone, address, city, postal_code, zone_id, is_primary) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [req.user.id, label, name, phone, address, city, postalCode || null, zoneId, makePrimary]
    );

    const [rows] = await conn.query(
      'SELECT id, label, name, phone, address, city, postal_code AS postalCode, zone_id AS zoneId, is_primary AS isPrimary FROM user_addresses WHERE user_id = ? ORDER BY is_primary DESC, id DESC',
      [req.user.id]
    );
    await conn.commit();
    return res.json({
      success: true,
      addresses: rows.map((r) => ({ ...r, id: String(r.id), isPrimary: Boolean(r.isPrimary) }))
    });
  } catch (error) {
    await conn.rollback();
    console.error('saveAddress error:', error);
    return res.status(500).json({ success: false, message: 'Gagal menyimpan alamat.' });
  } finally {
    conn.release();
  }
};

exports.setPrimaryAddress = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ success: false, message: 'ID alamat tidak valid.' });
    }
    await conn.beginTransaction();
    const [found] = await conn.query('SELECT id FROM user_addresses WHERE id = ? AND user_id = ?', [id, req.user.id]);
    if (found.length === 0) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Alamat tidak ditemukan.' });
    }
    await conn.query('UPDATE user_addresses SET is_primary = FALSE WHERE user_id = ?', [req.user.id]);
    await conn.query('UPDATE user_addresses SET is_primary = TRUE WHERE id = ? AND user_id = ?', [id, req.user.id]);
    const [rows] = await conn.query(
      'SELECT id, label, name, phone, address, city, postal_code AS postalCode, zone_id AS zoneId, is_primary AS isPrimary FROM user_addresses WHERE user_id = ? ORDER BY is_primary DESC, id DESC',
      [req.user.id]
    );
    await conn.commit();
    return res.json({
      success: true,
      addresses: rows.map((r) => ({ ...r, id: String(r.id), isPrimary: Boolean(r.isPrimary) }))
    });
  } catch (error) {
    await conn.rollback();
    console.error('setPrimaryAddress error:', error);
    return res.status(500).json({ success: false, message: 'Gagal mengubah alamat utama.' });
  } finally {
    conn.release();
  }
};

exports.deleteAddress = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ success: false, message: 'ID alamat tidak valid.' });
    }
    await conn.beginTransaction();
    await conn.query('DELETE FROM user_addresses WHERE id = ? AND user_id = ?', [id, req.user.id]);
    const [rows] = await conn.query(
      'SELECT id, label, name, phone, address, city, postal_code AS postalCode, zone_id AS zoneId, is_primary AS isPrimary FROM user_addresses WHERE user_id = ? ORDER BY is_primary DESC, id DESC',
      [req.user.id]
    );
    if (rows.length > 0 && !rows.some((r) => r.isPrimary)) {
      await conn.query('UPDATE user_addresses SET is_primary = TRUE WHERE id = ?', [rows[0].id]);
      rows[0].isPrimary = true;
    }
    await conn.commit();
    return res.json({
      success: true,
      addresses: rows.map((r) => ({ ...r, id: String(r.id), isPrimary: Boolean(r.isPrimary) }))
    });
  } catch (error) {
    await conn.rollback();
    console.error('deleteAddress error:', error);
    return res.status(500).json({ success: false, message: 'Gagal menghapus alamat.' });
  } finally {
    conn.release();
  }
};

// ============================================================================
// COUPONS (/api/coupons & /api/admin/coupons)
// ============================================================================

exports.validateCoupon = async (req, res) => {
  try {
    const code = sanitizeText(req.body.code || '', 40).toUpperCase();
    const subtotal = Math.max(0, Number(req.body.subtotal) || 0);
    if (!code) {
      return res.status(400).json({ success: false, message: 'Kode voucher wajib diisi.' });
    }

    const [rows] = await pool.query('SELECT * FROM coupons WHERE code = ? AND is_active = TRUE LIMIT 1', [code]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Kode voucher tidak ditemukan atau tidak aktif.' });
    }
    const c = rows[0];
    if (c.expires_at && new Date(c.expires_at).getTime() < Date.now() - 86400000) {
      return res.status(400).json({ success: false, message: 'Masa berlaku voucher sudah habis.' });
    }
    if (Number(c.used_count) >= Number(c.quota)) {
      return res.status(400).json({ success: false, message: 'Kuota voucher sudah habis.' });
    }
    const minPurchase = Number(c.min_purchase || 0);
    if (subtotal < minPurchase) {
      return res.status(400).json({
        success: false,
        message: `Minimal belanja Rp ${minPurchase.toLocaleString('id-ID')} untuk memakai voucher ini.`
      });
    }

    const discount =
      c.type === 'percent'
        ? Math.round((subtotal * Number(c.value)) / 100)
        : Math.min(subtotal, Number(c.value));

    return res.json({
      success: true,
      discount,
      voucher: {
        id: c.id,
        kode: c.code,
        tipe: c.type,
        nilai: Number(c.value),
        minBelanja: minPurchase
      }
    });
  } catch (error) {
    console.error('validateCoupon error:', error);
    return res.status(500).json({ success: false, message: 'Gagal memvalidasi voucher.' });
  }
};

exports.getPublicActiveCoupons = async (_req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, code, type, value, min_purchase, quota, used_count, expires_at, is_active
       FROM coupons
       WHERE is_active = 1
         AND (expires_at IS NULL OR expires_at >= CURDATE())
         AND (quota IS NULL OR quota = 0 OR used_count < quota)
       ORDER BY id DESC`
    );
    const coupons = rows.map((c) => ({
      id: c.id,
      kode: c.code,
      tipe: c.type,
      nilai: Number(c.value),
      minBelanja: Number(c.min_purchase || 0),
      kuota: Number(c.quota || 0),
      terpakai: Number(c.used_count || 0),
      berlakuSampai: c.expires_at ? new Date(c.expires_at).toISOString().slice(0, 10) : '',
      aktif: Boolean(c.is_active)
    }));
    return res.json({ success: true, coupons });
  } catch (error) {
    console.error('getPublicActiveCoupons error:', error);
    return res.status(500).json({ success: false, message: 'Gagal memuat promo aktif.' });
  }
};

exports.getAdminCoupons = async (_req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM coupons ORDER BY id DESC');
    const coupons = rows.map((c) => ({
      id: c.id,
      kode: c.code,
      tipe: c.type,
      nilai: Number(c.value),
      minBelanja: Number(c.min_purchase || 0),
      kuota: Number(c.quota || 0),
      terpakai: Number(c.used_count || 0),
      berakhir: c.expires_at ? new Date(c.expires_at).toISOString().slice(0, 10) : '',
      aktif: Boolean(c.is_active)
    }));
    return res.json({ success: true, coupons });
  } catch (error) {
    console.error('getAdminCoupons error:', error);
    return res.status(500).json({ success: false, message: 'Gagal memuat kupon promo.' });
  }
};

exports.createAdminCoupon = async (req, res) => {
  try {
    const code = sanitizeText(req.body.kode || req.body.code || '', 40).toUpperCase().replace(/\s+/g, '');
    const type = (req.body.tipe || req.body.type) === 'fixed' ? 'fixed' : 'percent';
    const value = Math.max(0, Math.round(Number(req.body.nilai ?? req.body.value) || 0));
    const minPurchase = Math.max(0, Math.round(Number(req.body.minBelanja ?? req.body.minPurchase) || 0));
    const quota = Math.max(1, Math.round(Number(req.body.kuota ?? req.body.quota) || 100));
    const expiresAt = sanitizeText(req.body.berakhir || req.body.expiresAt || '', 20) || null;
    if (!code || value <= 0) {
      return res.status(400).json({ success: false, message: 'Kode dan nilai diskon wajib diisi.' });
    }
    const [result] = await pool.query(
      'INSERT INTO coupons (code, type, value, min_purchase, quota, expires_at, is_active) VALUES (?, ?, ?, ?, ?, ?, TRUE)',
      [code, type, value, minPurchase, quota, expiresAt]
    );
    return res.status(201).json({ success: true, id: result.insertId });
  } catch (error) {
    if (error?.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ success: false, message: 'Kode kupon sudah digunakan.' });
    }
    console.error('createAdminCoupon error:', error);
    return res.status(500).json({ success: false, message: 'Gagal membuat kupon.' });
  }
};

exports.updateAdminCoupon = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ success: false, message: 'ID kupon tidak valid.' });
    }
    const code = sanitizeText(req.body.kode || req.body.code || '', 40).toUpperCase().replace(/\s+/g, '');
    const type = (req.body.tipe || req.body.type) === 'fixed' ? 'fixed' : 'percent';
    const value = Math.max(0, Math.round(Number(req.body.nilai ?? req.body.value) || 0));
    const minPurchase = Math.max(0, Math.round(Number(req.body.minBelanja ?? req.body.minPurchase) || 0));
    const quota = Math.max(1, Math.round(Number(req.body.kuota ?? req.body.quota) || 100));
    const isActive = req.body.aktif !== undefined ? Boolean(req.body.aktif) : true;
    await pool.query(
      'UPDATE coupons SET code = ?, type = ?, value = ?, min_purchase = ?, quota = ?, is_active = ? WHERE id = ?',
      [code, type, value, minPurchase, quota, isActive, id]
    );
    return res.json({ success: true });
  } catch (error) {
    console.error('updateAdminCoupon error:', error);
    return res.status(500).json({ success: false, message: 'Gagal memperbarui kupon.' });
  }
};

exports.deleteAdminCoupon = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ success: false, message: 'ID kupon tidak valid.' });
    }
    await pool.query('DELETE FROM coupons WHERE id = ?', [id]);
    return res.json({ success: true });
  } catch (error) {
    console.error('deleteAdminCoupon error:', error);
    return res.status(500).json({ success: false, message: 'Gagal menghapus kupon.' });
  }
};

// ============================================================================
// IT SERVICE BOOKINGS (/api/services & /api/admin/services)
// ============================================================================

exports.getBookedSlots = async (req, res) => {
  try {
    const date = sanitizeText(req.query.date || '', 20);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.json({ success: true, bookedSlots: [] });
    }
    const [rows] = await pool.query(
      "SELECT time_slot FROM service_bookings WHERE booking_date = ? AND status <> 'Dibatalkan'",
      [date]
    );
    return res.json({ success: true, bookedSlots: rows.map((r) => r.time_slot) });
  } catch (error) {
    console.error('getBookedSlots error:', error);
    return res.status(500).json({ success: false, message: 'Gagal memuat slot jadwal.' });
  }
};

exports.createServiceBooking = async (req, res) => {
  try {
    const name = sanitizeText(req.body.name || req.body.customerName || '', 150);
    const phone = sanitizeText(req.body.phone || '', 50);
    const device = sanitizeText(req.body.device || req.body.deviceName || '', 180);
    const serviceType = sanitizeText(req.body.serviceType || '', 120);
    const date = sanitizeText(req.body.date || req.body.bookingDate || '', 20);
    const slot = sanitizeText(req.body.slot || req.body.timeSlot || '', 30);
    const notes = sanitizeText(req.body.notes || '', 500);

    if (!name || !phone || !device || !serviceType || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !slot) {
      return res.status(400).json({ success: false, message: 'Lengkapi seluruh data booking servis.' });
    }

    const ticket = `TC-SRV-${Date.now().toString().slice(-6)}${Math.floor(10 + Math.random() * 89)}`;
    await pool.query(
      'INSERT INTO service_bookings (ticket, user_id, customer_name, phone, device_name, service_type, booking_date, time_slot, notes, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [ticket, req.user?.id || null, name, phone, device, serviceType, date, slot, notes || null, 'Diterima']
    );

    return res.status(201).json({
      success: true,
      booking: {
        ticket,
        name,
        phone,
        device,
        serviceType,
        date,
        slot,
        notes,
        status: 'Diterima'
      }
    });
  } catch (error) {
    if (error?.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        success: false,
        message: 'Slot jam pada tanggal tersebut sudah terisi. Silakan pilih slot lain.'
      });
    }
    console.error('createServiceBooking error:', error);
    return res.status(500).json({ success: false, message: 'Gagal membuat tiket booking servis.' });
  }
};

exports.trackServiceBooking = async (req, res) => {
  try {
    const ticket = sanitizeText(req.query.ticket || '', 40).toUpperCase();
    if (!ticket) {
      return res.status(400).json({ success: false, message: 'Nomor tiket wajib diisi.' });
    }
    const [rows] = await pool.query(
      'SELECT ticket, customer_name, phone, device_name, service_type, booking_date, time_slot, status, created_at FROM service_bookings WHERE ticket = ? LIMIT 1',
      [ticket]
    );
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Tiket booking tidak ditemukan.' });
    }
    const b = rows[0];
    return res.json({
      success: true,
      booking: {
        ticket: b.ticket,
        name: `${String(b.customer_name || 'T').slice(0, 2)}***`,
        phone: maskPhone(b.phone),
        device: b.device_name,
        serviceType: b.service_type,
        date: new Date(b.booking_date).toISOString().slice(0, 10),
        slot: b.time_slot,
        status: b.status,
        createdAt: b.created_at
      }
    });
  } catch (error) {
    console.error('trackServiceBooking error:', error);
    return res.status(500).json({ success: false, message: 'Gagal melacak tiket servis.' });
  }
};

exports.getAdminServiceBookings = async (_req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT ticket, customer_name AS name, phone, device_name AS device, service_type AS serviceType, booking_date AS date, time_slot AS slot, notes, status, created_at AS createdAt FROM service_bookings ORDER BY created_at DESC'
    );
    return res.json({
      success: true,
      bookings: rows.map((r) => ({ ...r, date: new Date(r.date).toISOString().slice(0, 10) }))
    });
  } catch (error) {
    console.error('getAdminServiceBookings error:', error);
    return res.status(500).json({ success: false, message: 'Gagal memuat daftar booking servis.' });
  }
};

exports.updateAdminServiceStatus = async (req, res) => {
  try {
    const ticket = sanitizeText(req.params.ticket || '', 40).toUpperCase();
    const status = sanitizeText(req.body.status || '', 30);
    if (!SERVICE_STATUSES.includes(status)) {
      return res.status(400).json({ success: false, message: 'Status tiket servis tidak valid.' });
    }
    const [result] = await pool.query('UPDATE service_bookings SET status = ? WHERE ticket = ?', [status, ticket]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Tiket tidak ditemukan.' });
    }
    return res.json({ success: true, ticket, status });
  } catch (error) {
    console.error('updateAdminServiceStatus error:', error);
    return res.status(500).json({ success: false, message: 'Gagal memperbarui status servis.' });
  }
};

// ============================================================================
// SECURITY AUDIT LOGS (/api/admin/audit-logs)
// ============================================================================

exports.getAdminAuditLogs = async (_req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, actor_id, actor_name, actor_email, actor_role, action, target, ip_address, user_agent, device_summary, created_at FROM audit_logs ORDER BY id DESC LIMIT 200'
    );
    const logs = rows.map((r) => ({
      id: `SRV-${r.id}`,
      aksi: r.action,
      target: r.target || '-',
      aktor: r.actor_name && r.actor_email ? `${r.actor_name} (${r.actor_email})` : r.actor_email || r.actor_name || 'System',
      role: r.actor_role || 'guest',
      lokasi: r.ip_address || '-',
      perangkat: r.device_summary || r.user_agent || '-',
      waktu: r.created_at
    }));
    return res.json({ success: true, logs });
  } catch (error) {
    console.error('getAdminAuditLogs error:', error);
    return res.status(500).json({ success: false, message: 'Gagal memuat audit log server.' });
  }
};

exports.createAdminAuditLog = async (req, res) => {
  try {
    const action = sanitizeText(req.body.aksi || req.body.action || '', 100);
    const target = sanitizeText(req.body.target || '-', 255);
    if (!action) {
      return res.status(400).json({ success: false, message: 'Aksi wajib diisi.' });
    }
    const ip = String(req.headers['x-forwarded-for'] || req.ip || '')
      .split(',')[0]
      .trim()
      .slice(0, 64);
    const ua = String(req.headers['user-agent'] || '').slice(0, 512);
    const deviceSummary = sanitizeText(req.body.perangkat || '', 150) || null;
    await pool.query(
      'INSERT INTO audit_logs (actor_id, actor_name, actor_email, actor_role, action, target, ip_address, user_agent, device_summary) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [req.user.id, req.user.name || 'Admin', req.user.email, req.user.role || 'admin', action, target, ip || null, ua || null, deviceSummary]
    );
    return res.status(201).json({ success: true });
  } catch (error) {
    console.error('createAdminAuditLog error:', error);
    return res.status(500).json({ success: false, message: 'Gagal menyimpan audit log.' });
  }
};
