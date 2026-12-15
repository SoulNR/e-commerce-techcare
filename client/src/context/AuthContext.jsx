import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  hashPassword,
  verifyPassword,
  sanitizeText,
  isValidEmail,
  isStrongPassword,
  getStoredAuthToken
} from '../utils/security';
import { appendAuditLog } from '../utils/audit';
import { triggerHaptic } from '../utils/haptics';
import {
  getFirebaseAuth,
  isFirebaseConfigured,
  normalizeIndoPhone,
  GoogleAuthProvider,
  RecaptchaVerifier,
  signInWithPopup,
  signInWithPhoneNumber
} from '../utils/firebase';

const AuthContext = createContext();

const API_MODE = (import.meta.env.VITE_API_MODE || 'demo').toLowerCase();
const API_URL = import.meta.env.VITE_API_URL || '/api';

const STORAGE_KEY_USER = 'techcare_auth_user_v4';
const STORAGE_KEY_TOKEN = 'techcare_auth_token_v4';
const STORAGE_KEY_USERS_DB = 'techcare_registered_users_v4';

// Akun demo bawaan dengan hash SHA-256 + salt (tanpa menyimpan password plaintext di kode/storage)
const DEFAULT_USERS = [
  {
    id: 'usr-admin-1',
    name: 'Admin TechCare',
    email: 'admin@techcare.id',
    passwordHash: 'sha256$tcadm9021a7c4f1$be194f414834a9f2deb9e0c127228b4c2ecf70ee0c3333cf3dcb9ab1ce50a1e6',
    role: 'admin',
    phone: '081234567890',
    isActive: true,
    createdAt: '2026-01-01T08:00:00Z'
  },
  {
    id: 'usr-buyer-1',
    name: 'Budi Santoso',
    email: 'buyer@techcare.id',
    passwordHash: 'sha256$tcbuy4418d9e2b3$e423c6f5ef967e78b42f59c2db68585dc1c43a0b8df954e0ddd23ca3029965fc',
    role: 'buyer',
    phone: '081298765432',
    isActive: true,
    createdAt: '2026-01-05T09:30:00Z'
  },
  {
    id: 'usr-buyer-2',
    name: 'Siti Rahmawati',
    email: 'siti.rahma@email.com',
    passwordHash: 'sha256$tcsit7731c0a8e5$669280596d7f0c902d3fbe1412c265fda57a8dc99053e8e9c2b4a0f72e50a322',
    role: 'buyer',
    phone: '085712398412',
    isActive: true,
    createdAt: '2026-01-12T14:20:00Z'
  }
];

function normalizeRole(role) {
  return role === 'admin' ? 'admin' : 'buyer';
}

function formatBirthDateForUi(val) {
  if (!val) return '';
  const s = String(val);
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(s)) return s;
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  return s;
}

function toPublicUser(u) {
  return {
    id: u.id,
    name: u.name,
    username: u.username || '',
    bio: u.bio || '',
    email: u.email,
    role: normalizeRole(u.role),
    phone: u.phone || '',
    gender: u.gender || '',
    birthDate: formatBirthDateForUi(u.birthDate || u.birth_date || ''),
    avatar: u.avatar || '',
    authProvider: u.auth_provider || u.authProvider || 'password',
    hasPassword:
      u.has_password !== undefined
        ? Boolean(u.has_password)
        : u.hasPassword !== undefined
        ? Boolean(u.hasPassword)
        : Boolean(u.passwordHash),
    isActive: u.isActive !== false,
    createdAt: u.createdAt || u.created_at || new Date().toISOString()
  };
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      if (API_MODE === 'api' && !getStoredAuthToken()) {
        localStorage.removeItem(STORAGE_KEY_USER);
        sessionStorage.removeItem(STORAGE_KEY_USER);
        return null;
      }
      const stored =
        localStorage.getItem(STORAGE_KEY_USER) || sessionStorage.getItem(STORAGE_KEY_USER);
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  const [rememberSession, setRememberSession] = useState(() => {
    try {
      return Boolean(localStorage.getItem(STORAGE_KEY_TOKEN) || localStorage.getItem(STORAGE_KEY_USER));
    } catch {
      return true;
    }
  });

  const persistAuthToken = (token, remember) => {
    try {
      if (remember) {
        localStorage.setItem(STORAGE_KEY_TOKEN, token);
        sessionStorage.removeItem(STORAGE_KEY_TOKEN);
      } else {
        sessionStorage.setItem(STORAGE_KEY_TOKEN, token);
        localStorage.removeItem(STORAGE_KEY_TOKEN);
      }
    } catch {
      // ignore storage errors
    }
  };

  const clearAuthStorage = () => {
    try {
      localStorage.removeItem(STORAGE_KEY_TOKEN);
      localStorage.removeItem(STORAGE_KEY_USER);
      sessionStorage.removeItem(STORAGE_KEY_TOKEN);
      sessionStorage.removeItem(STORAGE_KEY_USER);
    } catch {
      // ignore storage errors
    }
  };

  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState('login');
  const [authNotice, setAuthNotice] = useState('');
  const [authSuccessToast, setAuthSuccessToast] = useState('');
  const [pendingRedirectAction, setPendingRedirectAction] = useState(null);

  useEffect(() => {
    try {
      if (user) {
        const serialized = JSON.stringify(user);
        if (rememberSession) {
          localStorage.setItem(STORAGE_KEY_USER, serialized);
          sessionStorage.removeItem(STORAGE_KEY_USER);
        } else {
          sessionStorage.setItem(STORAGE_KEY_USER, serialized);
          localStorage.removeItem(STORAGE_KEY_USER);
        }
      } else {
        localStorage.removeItem(STORAGE_KEY_USER);
        sessionStorage.removeItem(STORAGE_KEY_USER);
      }
    } catch (e) {
      console.error('Error saving user session:', e);
    }
  }, [user, rememberSession]);

  // Sinkronisasi sesi JWT bila berjalan dalam mode full-stack API
  useEffect(() => {
    if (API_MODE !== 'api') return;
    const token = getStoredAuthToken();
    if (!token) return;

    fetch(`${API_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.success && data.user) {
          setUser(toPublicUser(data.user));
        } else {
          clearAuthStorage();
          setUser(null);
        }
      })
      .catch(() => {
        // Biarkan sesi lokal bila backend sementara tidak terjangkau
      });
  }, []);

  // Auto-login 1-Tap Magic Link (?otp_token=...) dari email OTP
  useEffect(() => {
    if (API_MODE !== 'api' || typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    const otpToken = url.searchParams.get('otp_token');
    if (!otpToken) return;

    url.searchParams.delete('otp_token');
    const cleanRelative = `${url.pathname}${url.search}${url.hash}` || '/';
    window.history.replaceState({}, '', cleanRelative);

    fetch(`${API_URL}/auth/email-otp/magic`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: otpToken })
    })
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (ok && data?.success && data.token && data.user) {
          const publicUser = toPublicUser(data.user);
          localStorage.setItem(STORAGE_KEY_TOKEN, data.token);
          setUser(publicUser);
          setIsAuthModalOpen(false);
          setAuthNotice('');
          triggerHaptic('success');
          setAuthSuccessToast(`Selamat datang, ${publicUser.name}`);
          setTimeout(() => setAuthSuccessToast(''), 3200);
        } else {
          triggerHaptic('error');
          setAuthModalTab('login');
          setAuthNotice(data?.message || 'Tautan masuk sudah kedaluwarsa. Silakan minta kode baru.');
          setIsAuthModalOpen(true);
        }
      })
      .catch(() => {
        setAuthModalTab('login');
        setAuthNotice('Gagal memverifikasi tautan masuk. Silakan coba lagi.');
        setIsAuthModalOpen(true);
      });
  }, []);

  const getRegisteredUsers = () => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_USERS_DB);
      if (!stored) {
        localStorage.setItem(STORAGE_KEY_USERS_DB, JSON.stringify(DEFAULT_USERS));
        return DEFAULT_USERS;
      }
      const parsed = JSON.parse(stored);
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_USERS;
    } catch {
      return DEFAULT_USERS;
    }
  };

  const saveRegisteredUsers = (usersList) => {
    try {
      localStorage.setItem(STORAGE_KEY_USERS_DB, JSON.stringify(usersList));
    } catch (e) {
      console.error('Error saving users DB:', e);
    }
  };

  const finishAuthSuccess = (sessionUser) => {
    const ttlMs = sessionUser?.role === 'admin' ? 2 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;
    const withExpiry = { ...sessionUser, expiresAt: Date.now() + ttlMs };
    setUser(withExpiry);
    setIsAuthModalOpen(false);
    setAuthNotice('');
    setAuthSuccessToast(`Selamat datang, ${withExpiry.name || 'Pengguna TechCare'}`);
    setTimeout(() => setAuthSuccessToast(''), 2800);
    triggerHaptic('success');

    if (pendingRedirectAction) {
      const fn = pendingRedirectAction;
      setPendingRedirectAction(null);
      fn(withExpiry);
    }
  };

  const login = async (email, password, rememberMe = false) => {
    const cleanEmail = sanitizeText(email, 190).toLowerCase();
    const cleanPass = String(password || '').trim();

    // Client-side rate limit / brute-force protection (5 failed attempts = 60s lockout)
    const LOCK_KEY = 'techcare_login_lock_v1';
    const getLockState = () => {
      try {
        return JSON.parse(localStorage.getItem(LOCK_KEY) || '{"fails":0,"until":0}');
      } catch {
        return { fails: 0, until: 0 };
      }
    };
    const lock = getLockState();
    if (lock.until && Date.now() < lock.until) {
      const waitSec = Math.ceil((lock.until - Date.now()) / 1000);
      throw new Error(`Terlalu banyak percobaan gagal. Coba lagi dalam ${waitSec} detik.`);
    }

    const recordFailedAttempt = () => {
      const nextFails = (lock.until && Date.now() >= lock.until ? 0 : lock.fails || 0) + 1;
      if (nextFails >= 5) {
        const until = Date.now() + 60 * 1000;
        localStorage.setItem(LOCK_KEY, JSON.stringify({ fails: 0, until }));
        throw new Error('Terlalu banyak percobaan gagal. Akun dikunci sementara 60 detik.');
      }
      localStorage.setItem(LOCK_KEY, JSON.stringify({ fails: nextFails, until: 0 }));
      return 5 - nextFails;
    };

    if (!isValidEmail(cleanEmail) || !cleanPass) {
      throw new Error('Masukkan alamat email yang valid dan password Anda.');
    }

    if (API_MODE === 'api') {
      const res = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, password: cleanPass, rememberMe: Boolean(rememberMe) })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        appendAuditLog({
          aksi: 'LOGIN_FAILED',
          target: cleanEmail,
          aktor: cleanEmail,
          role: 'guest'
        });
        throw new Error(data.message || 'Email atau password tidak sesuai.');
      }
      setRememberSession(Boolean(rememberMe));
      if (data.token) persistAuthToken(data.token, Boolean(rememberMe));
      const sessionUser = toPublicUser(data.user);
      appendAuditLog({
        aksi: sessionUser.role === 'admin' ? 'ADMIN_LOGIN' : 'USER_LOGIN',
        target: `${sessionUser.name} (${sessionUser.email})`,
        aktor: `${sessionUser.name} (${sessionUser.email})`,
        role: sessionUser.role
      });
      finishAuthSuccess(sessionUser);
      return { success: true, user: sessionUser };
    }

    await new Promise((r) => setTimeout(r, 300));
    const usersList = getRegisteredUsers();
    const found = usersList.find((u) => u.email.toLowerCase() === cleanEmail);

    if (!found) {
      appendAuditLog({
        aksi: 'LOGIN_FAILED',
        target: `${cleanEmail} (akun tidak ditemukan)`,
        aktor: cleanEmail,
        role: 'guest'
      });
      const rem = recordFailedAttempt();
      throw new Error(`Email atau password tidak sesuai. Sisa percobaan: ${rem}x.`);
    }

    if (found.isActive === false) {
      appendAuditLog({
        aksi: 'LOGIN_FAILED',
        target: `${cleanEmail} (akun nonaktif)`,
        aktor: cleanEmail,
        role: found.role || 'buyer'
      });
      throw new Error('Akun ini sedang dinonaktifkan oleh Administrator.');
    }

    const valid = await verifyPassword(cleanPass, found.passwordHash);
    if (!valid) {
      appendAuditLog({
        aksi: 'LOGIN_FAILED',
        target: `${cleanEmail} (password salah)`,
        aktor: cleanEmail,
        role: found.role || 'buyer'
      });
      const rem = recordFailedAttempt();
      throw new Error(`Email atau password tidak sesuai. Sisa percobaan: ${rem}x.`);
    }

    localStorage.removeItem(LOCK_KEY);
    const sessionUser = toPublicUser(found);
    appendAuditLog({
      aksi: sessionUser.role === 'admin' ? 'ADMIN_LOGIN' : 'USER_LOGIN',
      target: `${sessionUser.name} (${sessionUser.email})`,
      aktor: `${sessionUser.name} (${sessionUser.email})`,
      role: sessionUser.role
    });
    finishAuthSuccess(sessionUser);
    return { success: true, user: sessionUser };
  };

  const register = async ({ name, email, password, phone }) => {
    const cleanName = sanitizeText(name, 120);
    const cleanEmail = sanitizeText(email, 190).toLowerCase();
    const cleanPass = String(password || '').trim();
    const cleanPhone = sanitizeText(phone, 25);

    if (!cleanName || cleanName.length < 2) {
      throw new Error('Nama lengkap minimal 2 karakter.');
    }
    if (!isValidEmail(cleanEmail)) {
      throw new Error('Format alamat email tidak valid.');
    }
    if (!isStrongPassword(cleanPass, cleanEmail)) {
      throw new Error('Gunakan minimal 8 karakter dengan kombinasi huruf dan angka.');
    }

    if (API_MODE === 'api') {
      const res = await fetch(`${API_URL}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: cleanName, email: cleanEmail, password: cleanPass, phone: cleanPhone })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Gagal melakukan registrasi.');
      }
      if (data.token) localStorage.setItem(STORAGE_KEY_TOKEN, data.token);
      const sessionUser = toPublicUser(data.user);
      finishAuthSuccess(sessionUser);
      return { success: true, user: sessionUser };
    }

    await new Promise((r) => setTimeout(r, 350));
    const usersList = getRegisteredUsers();
    if (usersList.some((u) => u.email.toLowerCase() === cleanEmail)) {
      throw new Error('Email sudah terdaftar. Silakan gunakan menu Masuk.');
    }

    const passwordHash = await hashPassword(cleanPass);
    const newUser = {
      id: `usr-buyer-${Date.now()}`,
      name: cleanName,
      email: cleanEmail,
      passwordHash,
      role: 'buyer',
      phone: cleanPhone,
      isActive: true,
      createdAt: new Date().toISOString()
    };

    saveRegisteredUsers([...usersList, newUser]);
    const sessionUser = toPublicUser(newUser);
    finishAuthSuccess(sessionUser);
    return { success: true, user: sessionUser };
  };

  const updateProfile = async ({ name, username, bio, phone, gender, birthDate, avatar }) => {
    if (!user) return;
    const cleanName = sanitizeText(name || user.name, 80);
    const cleanUsername = sanitizeText(username || '', 40).replace(/\s+/g, '').toLowerCase();
    const cleanBio = sanitizeText(bio || '', 160);
    const cleanPhone = sanitizeText(phone || '', 25);
    const cleanGender = sanitizeText(gender || '', 20);
    const cleanBirth = sanitizeText(birthDate || '', 20);
    const safeAvatar =
      avatar === ''
        ? ''
        : typeof avatar === 'string' && avatar.startsWith('data:image/')
        ? avatar
        : user.avatar || '';
    const updated = {
      ...user,
      name: cleanName,
      username: cleanUsername,
      bio: cleanBio,
      phone: cleanPhone,
      gender: cleanGender,
      birthDate: cleanBirth,
      avatar: safeAvatar
    };
    setUser(updated);
    const list = getRegisteredUsers();
    const idx = list.findIndex((u) => u.email?.toLowerCase() === user.email?.toLowerCase());
    if (idx !== -1) {
      list[idx] = {
        ...list[idx],
        name: cleanName,
        username: cleanUsername,
        bio: cleanBio,
        phone: cleanPhone,
        gender: cleanGender,
        birthDate: cleanBirth,
        avatar: safeAvatar
      };
      saveRegisteredUsers(list);
    }
    if (API_MODE === 'api') {
      const token = getStoredAuthToken();
      if (!token) {
        throw new Error('Sesi lama terdeteksi. Silakan keluar dan masuk ulang.');
      }
      const res = await fetch(`${API_URL}/auth/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          name: cleanName,
          username: cleanUsername,
          bio: cleanBio,
          phone: cleanPhone,
          gender: cleanGender,
          birthDate: cleanBirth,
          avatar: safeAvatar
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.user) {
        throw new Error(data.message || 'Gagal menyimpan perubahan ke server.');
      }
      setUser(toPublicUser(data.user));
    }
  };

  const setAccountPassword = async ({ currentPassword = '', newPassword }) => {
    if (!user) throw new Error('Silakan masuk terlebih dahulu.');
    const cleanNew = String(newPassword || '').trim();
    if (!isStrongPassword(cleanNew)) {
      throw new Error('Password baru minimal 8 karakter dan tidak boleh menggunakan kata sandi umum.');
    }
    if (user.email && cleanNew.toLowerCase() === String(user.email).toLowerCase()) {
      throw new Error('Password tidak boleh sama dengan alamat email.');
    }

    if (API_MODE === 'api') {
      const token = getStoredAuthToken();
      if (!token) {
        throw new Error('Sesi kedaluwarsa. Silakan masuk ulang.');
      }
      const res = await fetch(`${API_URL}/auth/password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ currentPassword, newPassword: cleanNew })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Gagal menyimpan password.');
      }
      setUser((prev) => (prev ? { ...prev, hasPassword: true } : prev));
      return { success: true, message: data.message || 'Password berhasil disimpan.' };
    }

    const list = getRegisteredUsers();
    const idx = list.findIndex((u) => u.email?.toLowerCase() === user.email?.toLowerCase());
    const nextHash = await hashPassword(cleanNew);
    if (idx !== -1) {
      if (list[idx].passwordHash) {
        const ok = await verifyPassword(currentPassword, list[idx].passwordHash);
        if (!ok) throw new Error('Password saat ini tidak sesuai.');
      }
      list[idx] = { ...list[idx], passwordHash: nextHash };
      saveRegisteredUsers(list);
    }
    setUser((prev) => (prev ? { ...prev, hasPassword: true } : prev));
    return { success: true, message: 'Password berhasil disimpan.' };
  };

  const logout = () => {
    if (user) {
      appendAuditLog({
        aksi: user.role === 'admin' ? 'ADMIN_LOGOUT' : 'USER_LOGOUT',
        target: `${user.name} (${user.email})`,
        aktor: `${user.name} (${user.email})`,
        role: user.role || 'buyer'
      });
    }
    clearAuthStorage();
    setUser(null);
    setPendingRedirectAction(null);
  };

  const openAuthModal = (tab = 'login', notice = '', onRedirect = null) => {
    setAuthModalTab(tab);
    setAuthNotice(notice || '');
    if (onRedirect) {
      setPendingRedirectAction(() => onRedirect);
    } else {
      setPendingRedirectAction(null);
    }
    setIsAuthModalOpen(true);
  };

  const closeAuthModal = () => {
    setIsAuthModalOpen(false);
    setAuthNotice('');
    setPendingRedirectAction(null);
  };

  // Akses cepat demo untuk pengujian presentasi (hanya aktif pada mode demo)
  const loginAsDemoRole = async (targetRole) => {
    if (API_MODE === 'api') {
      throw new Error('Mode API aktif: silakan masuk menggunakan form email dan password.');
    }
    await new Promise((r) => setTimeout(r, 220));
    const usersList = getRegisteredUsers();
    const targetEmail = targetRole === 'admin' ? 'admin@techcare.id' : 'buyer@techcare.id';
    const found = usersList.find((u) => u.email.toLowerCase() === targetEmail) || DEFAULT_USERS[0];
    const sessionUser = toPublicUser(found);
    finishAuthSuccess(sessionUser);
    return { success: true, user: sessionUser };
  };

  const loginAsAdminDemo = () => loginAsDemoRole('admin');
  const loginAsBuyerDemo = () => loginAsDemoRole('buyer');

  // === Admin User Management ===
  const getUsers = async () => {
    if (API_MODE === 'api') {
      const token = getStoredAuthToken();
      const res = await fetch(`${API_URL}/admin/users`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok || !data.success) return { success: false, error: data.message };
      return { success: true, data: (data.users || []).map(toPublicUser) };
    }
    const list = getRegisteredUsers().map(toPublicUser);
    return { success: true, data: list };
  };

  const updateUserRole = async (userId, newRole) => {
    const normalized = normalizeRole(newRole);
    if (user && String(user.id) === String(userId)) {
      return { success: false, error: 'Anda tidak dapat mengubah role akun sendiri saat sedang login.' };
    }

    if (API_MODE === 'api') {
      const token = getStoredAuthToken();
      const res = await fetch(`${API_URL}/admin/users/${userId}/role`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ role: normalized === 'admin' ? 'admin' : 'customer' })
      });
      const data = await res.json();
      return res.ok && data.success ? { success: true } : { success: false, error: data.message };
    }

    const updated = getRegisteredUsers().map((u) =>
      String(u.id) === String(userId) ? { ...u, role: normalized } : u
    );
    saveRegisteredUsers(updated);
    return { success: true, data: updated.map(toPublicUser) };
  };

  const toggleUserActive = async (userId) => {
    if (user && String(user.id) === String(userId)) {
      return { success: false, error: 'Anda tidak dapat menonaktifkan akun Anda sendiri.' };
    }
    const updated = getRegisteredUsers().map((u) =>
      String(u.id) === String(userId) ? { ...u, isActive: u.isActive === false } : u
    );
    saveRegisteredUsers(updated);
    return { success: true, data: updated.map(toPublicUser) };
  };

  const deleteUserByAdmin = async (userId) => {
    if (user && String(user.id) === String(userId)) {
      return { success: false, error: 'Tidak dapat menghapus akun Anda sendiri.' };
    }
    if (API_MODE === 'api') {
      try {
        const token = getStoredAuthToken();
        const res = await fetch(`${API_URL}/admin/users/${userId}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` }
        });
        const data = await res.json();
        return res.ok && data.success
          ? { success: true }
          : { success: false, error: data.message || 'Gagal menghapus pengguna.' };
      } catch {
        return { success: false, error: 'Gagal menghubungi server.' };
      }
    }
    const remaining = getRegisteredUsers().filter((u) => String(u.id) !== String(userId));
    saveRegisteredUsers(remaining);
    return { success: true, data: remaining.map(toPublicUser) };
  };

  const deleteAccount = async () => {
    if (!user) return { success: false, error: 'Belum masuk akun.' };
    if (user.role === 'admin') {
      return { success: false, error: 'Akun Administrator tidak dapat dihapus sendiri.' };
    }
    if (API_MODE === 'api') {
      try {
        const token = getStoredAuthToken();
        const res = await fetch(`${API_URL}/auth/account`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` }
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          return { success: false, error: data.message || 'Gagal menghapus akun.' };
        }
      } catch {
        return { success: false, error: 'Gagal menghubungi server.' };
      }
    } else {
      const remaining = getRegisteredUsers().filter((u) => String(u.id) !== String(user.id));
      saveRegisteredUsers(remaining);
    }
    clearAuthStorage();
    setUser(null);
    return { success: true };
  };

  const createUserByAdmin = async ({ name, email, password, phone, role = 'buyer' }) => {
    const cleanName = sanitizeText(name, 120);
    const cleanEmail = sanitizeText(email, 190).toLowerCase();
    const cleanPass = String(password || '').trim();
    const cleanPhone = sanitizeText(phone, 25);

    if (!cleanName || !isValidEmail(cleanEmail) || !isStrongPassword(cleanPass)) {
      return { success: false, error: 'Nama, email valid, dan password minimal 6 karakter wajib diisi.' };
    }

    const usersList = getRegisteredUsers();
    if (usersList.some((u) => u.email.toLowerCase() === cleanEmail)) {
      return { success: false, error: 'Email sudah terdaftar di sistem.' };
    }

    const passwordHash = await hashPassword(cleanPass);
    const newUser = {
      id: `usr-${Date.now()}`,
      name: cleanName,
      email: cleanEmail,
      passwordHash,
      role: normalizeRole(role),
      phone: cleanPhone,
      isActive: true,
      createdAt: new Date().toISOString()
    };

    const updated = [...usersList, newUser];
    saveRegisteredUsers(updated);
    return { success: true, data: toPublicUser(newUser) };
  };

  const isAdmin = user?.role === 'admin';
  const isBuyer = user?.role === 'buyer';
  const isGuest = !user;

  const exchangeFirebaseToken = async (idToken, providerLabel) => {
    const res = await fetch(`${API_URL}/auth/firebase`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success || !data.user) {
      throw new Error(data.message || 'Gagal verifikasi akun dengan server.');
    }
    if (data.token) localStorage.setItem(STORAGE_KEY_TOKEN, data.token);
    const sessionUser = toPublicUser(data.user);
    appendAuditLog({
      aksi: sessionUser.role === 'admin' ? 'ADMIN_LOGIN' : 'USER_LOGIN',
      target: `${sessionUser.name} (${providerLabel})`,
      aktor: `${sessionUser.name} (${sessionUser.email})`,
      role: sessionUser.role
    });
    finishAuthSuccess(sessionUser);
    return { success: true, user: sessionUser };
  };

  const loginWithGoogle = async () => {
    if (API_MODE !== 'api') {
      throw new Error('Login Google membutuhkan mode API (server MySQL) aktif.');
    }
    if (!isFirebaseConfigured()) {
      throw new Error('Konfigurasi Firebase belum lengkap di client/.env.');
    }
    const auth = getFirebaseAuth();
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const cred = await signInWithPopup(auth, provider);
    const idToken = await cred.user.getIdToken();
    return exchangeFirebaseToken(idToken, 'google');
  };

  const sendPhoneOtp = async (rawPhone, recaptchaContainerId) => {
    if (API_MODE !== 'api') {
      throw new Error('OTP No. HP membutuhkan mode API (server MySQL) aktif.');
    }
    if (!isFirebaseConfigured()) {
      throw new Error('Konfigurasi Firebase belum lengkap di client/.env.');
    }
    const e164 = normalizeIndoPhone(rawPhone);
    if (!/^\+\d{9,15}$/.test(e164)) {
      throw new Error('Masukkan nomor HP Indonesia yang valid (mis. 081234567890).');
    }
    const auth = getFirebaseAuth();
    if (window._tcRecaptchaVerifier) {
      try {
        window._tcRecaptchaVerifier.clear();
      } catch {
        // ignore clear errors
      }
      window._tcRecaptchaVerifier = null;
    }
    const containerEl = document.getElementById(recaptchaContainerId);
    if (!containerEl) {
      throw new Error('Kontainer verifikasi reCAPTCHA tidak ditemukan.');
    }
    // Always mount RecaptchaVerifier on a fresh child node so retries never hit "already rendered"
    containerEl.innerHTML = '';
    const freshNode = document.createElement('div');
    containerEl.appendChild(freshNode);

    const verifier = new RecaptchaVerifier(auth, freshNode, {
      size: 'invisible'
    });
    window._tcRecaptchaVerifier = verifier;
    try {
      return await signInWithPhoneNumber(auth, e164, verifier);
    } catch (err) {
      try {
        verifier.clear();
      } catch {
        // ignore cleanup error
      }
      if (window._tcRecaptchaVerifier === verifier) {
        window._tcRecaptchaVerifier = null;
      }
      containerEl.innerHTML = '';
      throw err;
    }
  };

  const verifyPhoneOtp = async (confirmationResult, code) => {
    const cleanCode = String(code || '').replace(/\D/g, '').slice(0, 6);
    if (cleanCode.length !== 6) {
      throw new Error('Masukkan 6 digit kode OTP SMS.');
    }
    const cred = await confirmationResult.confirm(cleanCode);
    const idToken = await cred.user.getIdToken();
    return exchangeFirebaseToken(idToken, 'phone_otp');
  };

  const sendEmailOtp = async (rawEmail) => {
    if (API_MODE !== 'api') {
      throw new Error('OTP Email membutuhkan mode API (server MySQL) aktif.');
    }
    const cleanEmail = sanitizeText(rawEmail, 190).toLowerCase();
    if (!isValidEmail(cleanEmail)) {
      throw new Error('Masukkan alamat email yang valid.');
    }
    const res = await fetch(`${API_URL}/auth/email-otp/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: cleanEmail })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      throw new Error(data.message || 'Gagal mengirim kode OTP ke email.');
    }
    return data;
  };

  const verifyEmailOtp = async (rawEmail, code) => {
    if (API_MODE !== 'api') {
      throw new Error('OTP Email membutuhkan mode API (server MySQL) aktif.');
    }
    const cleanEmail = sanitizeText(rawEmail, 190).toLowerCase();
    const cleanCode = String(code || '').replace(/\D/g, '').slice(0, 6);
    if (!isValidEmail(cleanEmail) || cleanCode.length !== 6) {
      throw new Error('Masukkan email valid dan 6 digit kode OTP.');
    }
    const res = await fetch(`${API_URL}/auth/email-otp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: cleanEmail, code: cleanCode })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success || !data.user) {
      throw new Error(data.message || 'Kode OTP salah atau kedaluwarsa.');
    }
    if (data.token) localStorage.setItem(STORAGE_KEY_TOKEN, data.token);
    const sessionUser = toPublicUser(data.user);
    appendAuditLog({
      aksi: sessionUser.role === 'admin' ? 'ADMIN_LOGIN' : 'USER_LOGIN',
      target: `${sessionUser.name} (email_otp)`,
      aktor: `${sessionUser.name} (${sessionUser.email})`,
      role: sessionUser.role
    });
    finishAuthSuccess(sessionUser);
    return { success: true, user: sessionUser };
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAdmin,
        isBuyer,
        isGuest,
        apiMode: API_MODE,
        login,
        register,
        loginWithGoogle,
        sendPhoneOtp,
        verifyPhoneOtp,
        sendEmailOtp,
        verifyEmailOtp,
        updateProfile,
        setAccountPassword,
        logout,
        loginAsAdminDemo,
        loginAsBuyerDemo,
        getUsers,
        updateUserRole,
        toggleUserActive,
        deleteUserByAdmin,
        deleteAccount,
        createUserByAdmin,
        isAuthModalOpen,
        authModalTab,
        setAuthModalTab,
        authNotice,
        openAuthModal,
        closeAuthModal
      }}
    >
      {children}
      {authSuccessToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-16 sm:top-20 inset-x-3 z-[70] pointer-events-none flex justify-center"
        >
          <div className="pointer-events-auto inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-white/80 backdrop-blur-2xl backdrop-saturate-150 text-[#1D1D1F] text-[13px] font-medium shadow-[0_12px_36px_rgba(0,0,0,0.12)] ring-1 ring-black/[0.08] max-w-full sm:max-w-md animate-fade-in">
            <span className="w-5 h-5 rounded-full bg-[#34C759] text-white flex items-center justify-center shrink-0 text-[11px] font-bold">
              ✓
            </span>
            <span className="truncate">{authSuccessToast}</span>
          </div>
        </div>
      )}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
