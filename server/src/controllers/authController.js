const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { pool } = require('../config/db');
const { JWT_SECRET } = require('../middleware/auth');
const { sanitizeText, isValidEmail } = require('../middleware/security');
const { verifyFirebaseIdToken, sendBrevoOtpEmail } = require('../utils/authProviders');

function getDeviceSummary(req) {
  const ua = String(req.headers['user-agent'] || '').slice(0, 512);
  const browser = /Edg\//i.test(ua)
    ? 'Edge'
    : /Chrome\//i.test(ua)
    ? 'Chrome'
    : /Firefox\//i.test(ua)
    ? 'Firefox'
    : /Safari\//i.test(ua)
    ? 'Safari'
    : 'Browser';
  const os = /iPhone|iPad/i.test(ua)
    ? 'iOS'
    : /Android/i.test(ua)
    ? 'Android'
    : /Windows/i.test(ua)
    ? 'Windows'
    : /Mac OS X/i.test(ua)
    ? 'macOS'
    : /Linux/i.test(ua)
    ? 'Linux'
    : 'OS';
  return `${browser} · ${os}`;
}

async function writeAuditLog(req, { actorId = null, actorName = null, actorEmail = null, actorRole = 'guest', action, target = null }) {
  try {
    const ip = String(req.headers['x-forwarded-for'] || req.ip || '')
      .split(',')[0]
      .trim()
      .slice(0, 64);
    const ua = String(req.headers['user-agent'] || '').slice(0, 512);
    await pool.query(
      'INSERT INTO audit_logs (actor_id, actor_name, actor_email, actor_role, action, target, ip_address, user_agent, device_summary) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [actorId, actorName, actorEmail, actorRole, action, target, ip || null, ua || null, getDeviceSummary(req)]
    );
  } catch {
    // Non-blocking audit log so login stays resilient if table isn't migrated yet
  }
}

exports.register = async (req, res) => {
  try {
    const name = sanitizeText(req.body.name, 120);
    const email = sanitizeText(req.body.email, 190).toLowerCase();
    const password = String(req.body.password || '').trim();
    const phone = sanitizeText(req.body.phone, 30) || null;
    const address = sanitizeText(req.body.address, 300) || null;
    const city = sanitizeText(req.body.city, 100) || null;

    if (!name || name.length < 2) {
      return res.status(400).json({ success: false, message: 'Nama lengkap minimal 2 karakter.' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ success: false, message: 'Format email tidak valid.' });
    }
    const COMMON_PASSWORDS = new Set(['12345678', 'password', 'qwerty123', 'admin123', 'techcare123']);
    if (password.length < 8 || COMMON_PASSWORDS.has(password.toLowerCase())) {
      return res.status(400).json({
        success: false,
        message: 'Password minimal 8 karakter dan tidak boleh menggunakan kata sandi umum.'
      });
    }

    const [existing] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
    if (existing.length > 0) {
      return res.status(400).json({ success: false, message: 'Email sudah terdaftar. Silakan login.' });
    }

    const salt = await bcrypt.genSalt(10);
    const password_hash = await bcrypt.hash(password, salt);

    const [result] = await pool.query(
      'INSERT INTO users (name, email, password_hash, role, phone, address, city) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [name, email, password_hash, 'customer', phone, address, city]
    );

    const userId = result.insertId;
    const token = jwt.sign({ id: userId, email, name, role: 'customer' }, JWT_SECRET, {
      expiresIn: '7d'
    });

    return res.status(201).json({
      success: true,
      message: 'Registrasi berhasil!',
      token,
      user: { id: userId, name, email, role: 'customer', phone, has_password: true, auth_provider: 'password' }
    });
  } catch (error) {
    console.error('Register error:', error);
    return res.status(500).json({ success: false, message: 'Gagal melakukan registrasi.' });
  }
};

exports.login = async (req, res) => {
  try {
    const email = sanitizeText(req.body.email, 190).toLowerCase();
    const password = String(req.body.password || '').trim();

    if (!isValidEmail(email) || !password) {
      return res.status(400).json({ success: false, message: 'Email dan password wajib diisi.' });
    }

    const [users] = await pool.query('SELECT * FROM users WHERE email = ?', [email]);
    if (users.length === 0) {
      await writeAuditLog(req, { actorEmail: email, actorRole: 'guest', action: 'LOGIN_FAILED', target: `${email} (not found)` });
      return res.status(401).json({ success: false, message: 'Email atau password salah.' });
    }

    const user = users[0];
    if (!user.password_hash) {
      await writeAuditLog(req, {
        actorId: user.id,
        actorName: user.name,
        actorEmail: user.email,
        actorRole: user.role,
        action: 'LOGIN_FAILED',
        target: `${email} (provider=${user.auth_provider || 'oauth'}, no password)`
      });
      return res.status(401).json({
        success: false,
        message: 'Akun ini terdaftar melalui Google / Email OTP. Silakan masuk dengan metode tersebut.'
      });
    }
    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      await writeAuditLog(req, { actorId: user.id, actorName: user.name, actorEmail: user.email, actorRole: user.role, action: 'LOGIN_FAILED', target: `${email} (wrong password)` });
      return res.status(401).json({ success: false, message: 'Email atau password salah.' });
    }

    await writeAuditLog(req, {
      actorId: user.id,
      actorName: user.name,
      actorEmail: user.email,
      actorRole: user.role,
      action: user.role === 'admin' ? 'ADMIN_LOGIN' : 'USER_LOGIN',
      target: `${user.name} (${user.email})`
    });

    const rememberMe = Boolean(req.body.rememberMe);
    const token = jwt.sign(
      { id: user.id, email: user.email, name: user.name, role: user.role },
      JWT_SECRET,
      { expiresIn: rememberMe ? '30d' : '1d' }
    );

    return res.json({
      success: true,
      message: 'Login berhasil!',
      token,
      user: buildUserResponse(user)
    });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ success: false, message: 'Gagal login ke server.' });
  }
};

exports.getMe = async (req, res) => {
  try {
    const [users] = await pool.query(
      'SELECT id, name, username, bio, email, role, phone, gender, birth_date, avatar, address, city, auth_provider, (password_hash IS NOT NULL) AS has_password, created_at FROM users WHERE id = ?',
      [req.user.id]
    );

    if (users.length === 0) {
      return res.status(404).json({ success: false, message: 'User tidak ditemukan.' });
    }

    return res.json({
      success: true,
      user: { ...users[0], has_password: Boolean(users[0].has_password) }
    });
  } catch (error) {
    console.error('getMe error:', error);
    return res.status(500).json({ success: false, message: 'Gagal mengambil profil pengguna.' });
  }
};

exports.updateProfile = async (req, res) => {
  try {
    const cleanName = sanitizeText(req.body.name || '', 80);
    const cleanUsername = sanitizeText(req.body.username || '', 40).replace(/\s+/g, '').toLowerCase();
    const cleanBio = sanitizeText(req.body.bio || '', 160);
    const cleanPhone = sanitizeText(req.body.phone || '', 25);
    const cleanGender = sanitizeText(req.body.gender || '', 20);
    const rawBirth = req.body.birthDate ? sanitizeText(req.body.birthDate, 20) : '';
    const ddmmyyyy = rawBirth.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    const cleanBirth = ddmmyyyy
      ? `${ddmmyyyy[3]}-${ddmmyyyy[2]}-${ddmmyyyy[1]}`
      : /^\d{4}-\d{2}-\d{2}$/.test(rawBirth)
      ? rawBirth
      : null;
    const rawAvatar = req.body.avatar;
    const cleanAvatar =
      rawAvatar === ''
        ? null
        : typeof rawAvatar === 'string' &&
          /^data:image\/(jpeg|png|webp);base64,/.test(rawAvatar) &&
          rawAvatar.length <= 300000
        ? rawAvatar
        : undefined;

    if (!cleanName) {
      return res.status(400).json({ success: false, message: 'Nama lengkap wajib diisi.' });
    }

    if (cleanAvatar !== undefined) {
      await pool.query(
        'UPDATE users SET name = ?, username = ?, bio = ?, phone = ?, gender = ?, birth_date = ?, avatar = ? WHERE id = ?',
        [cleanName, cleanUsername || null, cleanBio || null, cleanPhone || null, cleanGender || null, cleanBirth || null, cleanAvatar, req.user.id]
      );
    } else {
      await pool.query(
        'UPDATE users SET name = ?, username = ?, bio = ?, phone = ?, gender = ?, birth_date = ? WHERE id = ?',
        [cleanName, cleanUsername || null, cleanBio || null, cleanPhone || null, cleanGender || null, cleanBirth || null, req.user.id]
      );
    }

    const [users] = await pool.query(
      'SELECT id, name, username, bio, email, role, phone, gender, birth_date, avatar, address, city, auth_provider, (password_hash IS NOT NULL) AS has_password, created_at FROM users WHERE id = ?',
      [req.user.id]
    );

    return res.json({
      success: true,
      user: { ...users[0], has_password: Boolean(users[0].has_password) }
    });
  } catch (error) {
    console.error('updateProfile error:', error);
    return res.status(500).json({ success: false, message: 'Gagal memperbarui profil pengguna.' });
  }
};

function buildUserResponse(user) {
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    bio: user.bio,
    email: user.email,
    role: user.role,
    phone: user.phone,
    gender: user.gender,
    birth_date: user.birth_date,
    avatar: user.avatar,
    address: user.address,
    city: user.city,
    auth_provider: user.auth_provider || 'password',
    has_password: Boolean(user.password_hash || user.has_password)
  };
}

exports.setOrChangePassword = async (req, res) => {
  try {
    const currentPassword = String(req.body.currentPassword || '').trim();
    const newPassword = String(req.body.newPassword || '').trim();
    const COMMON_PASSWORDS = new Set(['12345678', 'password', 'qwerty123', 'admin123', 'techcare123']);

    if (newPassword.length < 8 || COMMON_PASSWORDS.has(newPassword.toLowerCase())) {
      return res.status(400).json({
        success: false,
        message: 'Password baru minimal 8 karakter dan tidak boleh menggunakan kata sandi umum.'
      });
    }

    const [users] = await pool.query('SELECT * FROM users WHERE id = ? LIMIT 1', [req.user.id]);
    if (users.length === 0) {
      return res.status(404).json({ success: false, message: 'Akun tidak ditemukan.' });
    }
    const user = users[0];

    if (user.email && newPassword.toLowerCase() === String(user.email).toLowerCase()) {
      return res.status(400).json({ success: false, message: 'Password tidak boleh sama dengan alamat email.' });
    }

    const hadPassword = Boolean(user.password_hash);
    if (hadPassword) {
      if (!currentPassword) {
        return res.status(400).json({ success: false, message: 'Masukkan password saat ini untuk verifikasi.' });
      }
      const match = await bcrypt.compare(currentPassword, user.password_hash);
      if (!match) {
        return res.status(401).json({ success: false, message: 'Password saat ini tidak sesuai.' });
      }
    }

    const salt = await bcrypt.genSalt(10);
    const nextHash = await bcrypt.hash(newPassword, salt);
    await pool.query('UPDATE users SET password_hash = ?, updated_at = NOW() WHERE id = ?', [
      nextHash,
      req.user.id
    ]);

    await writeAuditLog(req, {
      actorId: user.id,
      actorName: user.name,
      actorEmail: user.email,
      actorRole: user.role,
      action: hadPassword ? 'PASSWORD_CHANGED' : 'PASSWORD_SET',
      target: `${user.email}`
    });

    return res.json({
      success: true,
      message: hadPassword ? 'Password berhasil diperbarui.' : 'Password berhasil dibuat! Sekarang Anda juga bisa masuk dengan email & password.',
      has_password: true
    });
  } catch (error) {
    console.error('setOrChangePassword error:', error);
    return res.status(500).json({ success: false, message: 'Gagal menyimpan password.' });
  }
};

function hashOtpCode(email, code) {
  return crypto.createHash('sha256').update(`${email}:${code}:${JWT_SECRET}`).digest('hex');
}

exports.firebaseLogin = async (req, res) => {
  try {
    const idToken = String(req.body.idToken || '').trim();
    if (!idToken) {
      return res.status(400).json({ success: false, message: 'Token autentikasi tidak ditemukan.' });
    }

    const fb = await verifyFirebaseIdToken(idToken);
    const provider = fb.signInProvider === 'phone' ? 'phone' : 'google';
    const rawPhone = fb.phoneNumber || '';
    const localPhone = rawPhone.startsWith('+62') ? `0${rawPhone.slice(3)}` : rawPhone;

    let users = [];
    if (fb.email) {
      [users] = await pool.query(
        'SELECT * FROM users WHERE firebase_uid = ? OR email = ? LIMIT 1',
        [fb.uid, fb.email]
      );
    } else if (rawPhone) {
      [users] = await pool.query(
        'SELECT * FROM users WHERE firebase_uid = ? OR phone IN (?, ?) LIMIT 1',
        [fb.uid, rawPhone, localPhone]
      );
    } else {
      [users] = await pool.query('SELECT * FROM users WHERE firebase_uid = ? LIMIT 1', [fb.uid]);
    }

    let user = users[0];
    if (!user) {
      const displayName = sanitizeText(
        fb.name || (fb.email ? fb.email.split('@')[0] : localPhone || 'Pengguna TechCare'),
        120
      );
      const emailToSave = fb.email || `phone.${fb.uid.slice(0, 12)}@phone.techcare.local`;
      const [result] = await pool.query(
        'INSERT INTO users (name, email, password_hash, firebase_uid, auth_provider, role, phone, avatar) VALUES (?, ?, NULL, ?, ?, ?, ?, ?)',
        [displayName, emailToSave, fb.uid, provider, 'customer', localPhone || null, fb.picture || null]
      );
      const [created] = await pool.query('SELECT * FROM users WHERE id = ?', [result.insertId]);
      user = created[0];
    } else if (!user.firebase_uid || (!user.avatar && fb.picture)) {
      await pool.query(
        'UPDATE users SET firebase_uid = COALESCE(firebase_uid, ?), avatar = COALESCE(avatar, ?) WHERE id = ?',
        [fb.uid, fb.picture || null, user.id]
      );
      const [refreshed] = await pool.query('SELECT * FROM users WHERE id = ?', [user.id]);
      user = refreshed[0];
    }

    await writeAuditLog(req, {
      actorId: user.id,
      actorName: user.name,
      actorEmail: user.email,
      actorRole: user.role,
      action: user.role === 'admin' ? 'ADMIN_LOGIN' : 'USER_LOGIN',
      target: `${user.name} (${provider})`
    });

    const rememberMe = Boolean(req.body.rememberMe);
    const token = jwt.sign(
      { id: user.id, email: user.email, name: user.name, role: user.role },
      JWT_SECRET,
      { expiresIn: rememberMe ? '30d' : '1d' }
    );

    return res.json({
      success: true,
      message: 'Login berhasil!',
      token,
      user: buildUserResponse(user)
    });
  } catch (error) {
    console.error('firebaseLogin error:', error);
    return res.status(401).json({ success: false, message: error.message || 'Autentikasi gagal.' });
  }
};

exports.sendEmailOtp = async (req, res) => {
  try {
    const email = sanitizeText(req.body.email, 190).toLowerCase();
    if (!isValidEmail(email)) {
      return res.status(400).json({ success: false, message: 'Masukkan alamat email yang valid.' });
    }

    const [recent] = await pool.query(
      'SELECT id FROM email_otps WHERE email = ? AND TIMESTAMPDIFF(SECOND, created_at, NOW()) < 45 LIMIT 1',
      [email]
    );
    if (recent.length > 0) {
      return res.status(429).json({
        success: false,
        message: 'Tunggu 45 detik sebelum meminta kode OTP baru.'
      });
    }

    const otpCode = String(crypto.randomInt(100000, 1000000));
    const codeHash = hashOtpCode(email, otpCode);

    await pool.query('DELETE FROM email_otps WHERE email = ?', [email]);
    await pool.query(
      'INSERT INTO email_otps (email, code_hash, attempts, expires_at) VALUES (?, ?, 0, DATE_ADD(NOW(), INTERVAL 5 MINUTE))',
      [email, codeHash]
    );

    const rawOrigin = String(req.headers.origin || process.env.PUBLIC_APP_URL || '').trim();
    const cleanOrigin = /^https?:\/\//i.test(rawOrigin) ? rawOrigin.replace(/\/$/, '') : '';
    const publicLogoUrl = /^https:\/\//i.test(cleanOrigin) && !/localhost|127\.0\.0\.1/i.test(cleanOrigin)
      ? `${cleanOrigin}/logo-mark.png`
      : '';
    const magicToken = jwt.sign(
      { type: 'email_magic_otp', email, code: otpCode },
      JWT_SECRET,
      { expiresIn: '5m' }
    );
    const appBaseUrl = cleanOrigin || 'https://techcare.lippsrv.my.id';
    const magicLinkUrl = `${appBaseUrl}/?otp_token=${encodeURIComponent(magicToken)}`;

    await sendBrevoOtpEmail({
      toEmail: email,
      otpCode,
      deviceSummary: getDeviceSummary(req),
      logoUrl: publicLogoUrl,
      magicLinkUrl
    });

    return res.json({
      success: true,
      message: `Kode OTP 6 digit telah dikirim ke ${email}.`
    });
  } catch (error) {
    console.error('sendEmailOtp error:', error);
    return res.status(500).json({
      success: false,
      message: 'Gagal mengirim email OTP. Periksa konfigurasi email di server.'
    });
  }
};

exports.getMyLoginHistory = async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, action, target, ip_address, device_summary, created_at
       FROM audit_logs
       WHERE actor_id = ?
       ORDER BY created_at DESC
       LIMIT 10`,
      [req.user.id]
    );
    return res.json({ success: true, history: rows });
  } catch (error) {
    console.error('getMyLoginHistory error:', error);
    return res.status(500).json({ success: false, message: 'Gagal memuat riwayat perangkat.' });
  }
};

async function completeEmailOtpLogin(req, email, methodLabel = 'email_otp') {
  await pool.query('DELETE FROM email_otps WHERE email = ?', [email]);

  let [users] = await pool.query('SELECT * FROM users WHERE email = ? LIMIT 1', [email]);
  let user = users[0];
  if (!user) {
    const displayName = sanitizeText(email.split('@')[0] || 'Pembeli TechCare', 120);
    const [result] = await pool.query(
      'INSERT INTO users (name, email, password_hash, auth_provider, role) VALUES (?, ?, NULL, ?, ?)',
      [displayName, email, 'email_otp', 'customer']
    );
    const [created] = await pool.query('SELECT * FROM users WHERE id = ?', [result.insertId]);
    user = created[0];
  }

  await writeAuditLog(req, {
    actorId: user.id,
    actorName: user.name,
    actorEmail: user.email,
    actorRole: user.role,
    action: user.role === 'admin' ? 'ADMIN_LOGIN' : 'USER_LOGIN',
    target: `${user.name} (${methodLabel})`
  });

  const token = jwt.sign(
    { id: user.id, email: user.email, name: user.name, role: user.role },
    JWT_SECRET,
    { expiresIn: '7d' }
  );

  return { token, user: buildUserResponse(user) };
}

exports.verifyEmailOtp = async (req, res) => {
  try {
    const email = sanitizeText(req.body.email, 190).toLowerCase();
    const code = String(req.body.code || '').replace(/\D/g, '').slice(0, 6);

    if (!isValidEmail(email) || code.length !== 6) {
      return res.status(400).json({ success: false, message: 'Email dan kode OTP 6 digit wajib diisi.' });
    }

    const [rows] = await pool.query(
      'SELECT * FROM email_otps WHERE email = ? ORDER BY id DESC LIMIT 1',
      [email]
    );
    if (rows.length === 0) {
      return res.status(400).json({ success: false, message: 'Kode OTP tidak ditemukan atau sudah dipakai.' });
    }

    const record = rows[0];
    if (record.attempts >= 5) {
      return res.status(429).json({
        success: false,
        message: 'Terlalu banyak percobaan salah. Silakan minta kode OTP baru.'
      });
    }

    if (new Date(record.expires_at).getTime() <= Date.now()) {
      await pool.query('DELETE FROM email_otps WHERE id = ?', [record.id]);
      return res.status(400).json({ success: false, message: 'Kode OTP kedaluwarsa. Silakan minta kode baru.' });
    }

    const expectedHash = hashOtpCode(email, code);
    const match = crypto.timingSafeEqual(Buffer.from(record.code_hash), Buffer.from(expectedHash));
    if (!match) {
      await pool.query('UPDATE email_otps SET attempts = attempts + 1 WHERE id = ?', [record.id]);
      await writeAuditLog(req, { actorEmail: email, actorRole: 'guest', action: 'LOGIN_FAILED', target: `${email} (email OTP salah)` });
      return res.status(401).json({ success: false, message: 'Kode OTP salah.' });
    }

    const { token, user } = await completeEmailOtpLogin(req, email, 'email_otp');
    return res.json({
      success: true,
      message: 'Verifikasi OTP berhasil!',
      token,
      user
    });
  } catch (error) {
    console.error('verifyEmailOtp error:', error);
    return res.status(500).json({ success: false, message: 'Gagal memverifikasi kode OTP.' });
  }
};

exports.verifyEmailMagicLink = async (req, res) => {
  try {
    const magicToken = String(req.body.token || '').trim();
    if (!magicToken) {
      return res.status(400).json({ success: false, message: 'Tautan login tidak valid.' });
    }

    let payload;
    try {
      payload = jwt.verify(magicToken, JWT_SECRET);
    } catch {
      return res.status(401).json({ success: false, message: 'Tautan masuk sudah kedaluwarsa atau tidak valid.' });
    }

    if (payload?.type !== 'email_magic_otp' || !isValidEmail(payload.email) || !/^\d{6}$/.test(String(payload.code || ''))) {
      return res.status(400).json({ success: false, message: 'Tautan login tidak valid.' });
    }

    const email = sanitizeText(payload.email, 190).toLowerCase();
    const [rows] = await pool.query(
      'SELECT * FROM email_otps WHERE email = ? ORDER BY id DESC LIMIT 1',
      [email]
    );
    if (rows.length === 0) {
      return res.status(400).json({ success: false, message: 'Tautan masuk sudah dipakai atau tidak ditemukan.' });
    }

    const record = rows[0];
    if (new Date(record.expires_at).getTime() <= Date.now()) {
      await pool.query('DELETE FROM email_otps WHERE id = ?', [record.id]);
      return res.status(400).json({ success: false, message: 'Tautan masuk sudah kedaluwarsa. Silakan minta baru.' });
    }

    const expectedHash = hashOtpCode(email, String(payload.code));
    const match = crypto.timingSafeEqual(Buffer.from(record.code_hash), Buffer.from(expectedHash));
    if (!match) {
      return res.status(401).json({ success: false, message: 'Tautan masuk sudah tidak berlaku.' });
    }

    const { token, user } = await completeEmailOtpLogin(req, email, 'email_magic_link');
    return res.json({
      success: true,
      message: 'Berhasil masuk melalui tautan verifikasi!',
      token,
      user
    });
  } catch (error) {
    console.error('verifyEmailMagicLink error:', error);
    return res.status(500).json({ success: false, message: 'Gagal memverifikasi tautan masuk.' });
  }
};

exports.getSyncState = async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT cart_json, wishlist_json FROM user_sync_state WHERE user_id = ? LIMIT 1',
      [req.user.id]
    );
    let cart = [];
    let wishlist = [];
    if (rows.length > 0) {
      try {
        const parsedCart = JSON.parse(rows[0].cart_json || '[]');
        if (Array.isArray(parsedCart)) cart = parsedCart;
      } catch {
        cart = [];
      }
      try {
        const parsedWish = JSON.parse(rows[0].wishlist_json || '[]');
        if (Array.isArray(parsedWish)) wishlist = parsedWish;
      } catch {
        wishlist = [];
      }
    }
    return res.json({ success: true, cart, wishlist });
  } catch (error) {
    console.error('getSyncState error:', error);
    return res.status(500).json({ success: false, message: 'Gagal memuat keranjang & favorit akun.' });
  }
};

exports.saveSyncState = async (req, res) => {
  try {
    const hasCart = Array.isArray(req.body.cart);
    const hasWishlist = Array.isArray(req.body.wishlist);
    if (!hasCart && !hasWishlist) {
      return res.status(400).json({ success: false, message: 'Data sinkronisasi tidak valid.' });
    }

    const cartJson = hasCart ? JSON.stringify(req.body.cart.slice(0, 50)) : null;
    const wishlistJson = hasWishlist ? JSON.stringify(req.body.wishlist.slice(0, 100)) : null;

    await pool.query(
      `INSERT INTO user_sync_state (user_id, cart_json, wishlist_json)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE
         cart_json = COALESCE(VALUES(cart_json), cart_json),
         wishlist_json = COALESCE(VALUES(wishlist_json), wishlist_json)`,
      [req.user.id, cartJson, wishlistJson]
    );

    return res.json({ success: true });
  } catch (error) {
    console.error('saveSyncState error:', error);
    return res.status(500).json({ success: false, message: 'Gagal menyimpan keranjang & favorit akun.' });
  }
};

exports.deleteMyAccount = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const userId = Number(req.user.id);
    if (req.user.role === 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Akun Administrator tidak dapat dihapus sendiri demi menjaga akses sistem.'
      });
    }

    await conn.beginTransaction();
    await conn.query('UPDATE orders SET user_id = NULL WHERE user_id = ?', [userId]);
    await conn.query('UPDATE service_bookings SET user_id = NULL WHERE user_id = ?', [userId]);
    await conn.query('DELETE FROM user_addresses WHERE user_id = ?', [userId]);
    await conn.query('DELETE FROM user_sync_state WHERE user_id = ?', [userId]);
    const [result] = await conn.query('DELETE FROM users WHERE id = ?', [userId]);
    await conn.commit();

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Akun tidak ditemukan.' });
    }
    return res.json({ success: true, message: 'Akun berhasil dihapus secara permanen.' });
  } catch (error) {
    await conn.rollback().catch(() => {});
    console.error('deleteMyAccount error:', error);
    return res.status(500).json({ success: false, message: 'Gagal menghapus akun.' });
  } finally {
    conn.release();
  }
};
