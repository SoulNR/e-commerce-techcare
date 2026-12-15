import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Check,
  ShieldCheck,
  Calendar,
  Camera,
  Image as ImageIcon,
  Eye,
  EyeOff,
  Copy,
  MapPin,
  Plus,
  Lock,
  SlidersHorizontal,
  Trash2,
  Pencil,
  Navigation,
  User as UserIcon
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  fetchAddressesApi,
  saveAddressApi,
  setPrimaryAddressApi,
  deleteAddressApi,
  formatNominatimAddress,
  detectShippingZoneId
} from '../utils/addresses';
import { maskPhone } from '../utils/format';
import { triggerHaptic } from '../utils/haptics';

const PROVIDER_LABELS = {
  google: 'Google',
  email_otp: 'Email OTP',
  phone: 'No. HP',
  password: 'Password'
};

/**
 * Apple ID & Tokopedia-inspired Informasi Akun Hub (Desktop Modal & Mobile Page):
 * - Informasi akun (Menu utama): Profil, Alamat, Keamanan & Password, Privasi
 * - Profil: Info profil (Nama, Username, Bio, Foto) & Info pribadi (User ID + salin, Email, HP, Gender, Tanggal lahir)
 * - Alamat: Daftar alamat tersimpan, Alamat Utama, Edit/Hapus, & GPS Otomatis
 * - Keamanan & Password: Buat password pertama (untuk akun Google / Email OTP) atau Ubah password
 * - Privasi: Preferensi rekomendasi produk yang dipersonalisasi (tersimpan per akun)
 */
export default function AccountModal({ isOpen, onClose, onGoAdmin, asPage = false }) {
  const { user, isAdmin, apiMode, logout, updateProfile, setAccountPassword, deleteAccount } = useAuth();
  const [view, setView] = useState('menu'); // 'menu' | 'profile' | 'addresses' | 'security' | 'privacy'

  // Profile states
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [phone, setPhone] = useState('');
  const [gender, setGender] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [avatar, setAvatar] = useState('');
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showPhotoSheet, setShowPhotoSheet] = useState(false);
  const [showPhotoPreview, setShowPhotoPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveToast, setSaveToast] = useState('');
  const [saveError, setSaveError] = useState('');

  // Addresses states
  const [addresses, setAddresses] = useState([]);
  const [loadingAddr, setLoadingAddr] = useState(false);
  const [showAddrForm, setShowAddrForm] = useState(false);
  const [addrForm, setAddrForm] = useState({
    id: '',
    label: 'Rumah',
    name: '',
    phone: '',
    address: '',
    city: '',
    postalCode: '',
    isPrimary: false
  });
  const [addrBusy, setAddrBusy] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [addrError, setAddrError] = useState('');

  // Security / Password states
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassFields, setShowPassFields] = useState(false);
  const [passBusy, setPassBusy] = useState(false);
  const [passError, setPassError] = useState('');
  const [loginHistory, setLoginHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Privacy states
  const [personalizedRecs, setPersonalizedRecs] = useState(true);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteAccountError, setDeleteAccountError] = useState('');
  const [showCameraModal, setShowCameraModal] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const stopCameraStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setShowCameraModal(false);
  };

  const openLiveCamera = async () => {
    setShowPhotoSheet(false);
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Browser atau perangkat ini tidak mendukung akses kamera langsung.');
      setShowCameraModal(true);
      return;
    }
    setShowCameraModal(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user' },
        audio: false
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch {
      setCameraError('Izin kamera ditolak atau kamera tidak ditemukan. Gunakan "Unggah foto" untuk memilih file.');
    }
  };

  useEffect(() => () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
    }
  }, []);

  const showQuickToast = (msg) => {
    setSaveToast(msg);
    triggerHaptic('tap');
    setTimeout(() => setSaveToast(''), 2600);
  };

  useEffect(() => {
    if (!isOpen || !user || view !== 'security' || apiMode !== 'api') return;
    let cancelled = false;
    setLoadingHistory(true);
    const token = localStorage.getItem('techcare_auth_token_v4') || sessionStorage.getItem('techcare_auth_token_v4');
    const apiBase = import.meta.env?.VITE_API_URL || '/api';
    if (!token) {
      setLoadingHistory(false);
      return;
    }
    fetch(`${apiBase}/auth/login-history`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled && data?.success && Array.isArray(data.history)) {
          setLoginHistory(data.history);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingHistory(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, user, view, apiMode]);

  useEffect(() => {
    if (isOpen && user) {
      setView('menu');
      setName(user.name || '');
      setUsername(user.username || (user.email ? user.email.split('@')[0] : ''));
      setBio(user.bio || '');
      setPhone(user.phone || '');
      setGender(user.gender || '');
      setBirthDate(user.birthDate || '');
      setAvatar(user.avatar || '');
      setSaved(false);
      setSaveError('');
      setPassError('');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowAddrForm(false);
      setAddrError('');

      try {
        const storedPref = localStorage.getItem(`techcare_privacy_recs_${user.id}`);
        setPersonalizedRecs(storedPref === null ? true : storedPref === 'true');
      } catch {
        setPersonalizedRecs(true);
      }

      setLoadingAddr(true);
      fetchAddressesApi(user.id)
        .then((list) => setAddresses(Array.isArray(list) ? list : []))
        .catch(() => {})
        .finally(() => setLoadingAddr(false));
    }
  }, [isOpen, user]);

  useEffect(() => {
    if (!isOpen || !user || view !== 'security' || apiMode !== 'api') return;
    let cancelled = false;
    setLoadingHistory(true);
    const token = localStorage.getItem('techcare_auth_token_v4') || sessionStorage.getItem('techcare_auth_token_v4');
    const apiBase = import.meta.env?.VITE_API_URL || '/api';
    if (!token) {
      setLoadingHistory(false);
      return;
    }
    fetch(`${apiBase}/auth/login-history`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled && data?.success && Array.isArray(data.history)) {
          setLoginHistory(data.history);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingHistory(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, user, view, apiMode]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (view !== 'menu') setView('menu');
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose, view]);

  if (!isOpen || !user) return null;

  const userIdDisplay = user.id || `TC-${String(user.email || 'USER').slice(0, 6).toUpperCase()}`;
  const initialUsername = user.username || (user.email ? user.email.split('@')[0] : '');
  const hasChanges =
    name !== (user.name || '') ||
    username !== initialUsername ||
    bio !== (user.bio || '') ||
    phone !== (user.phone || '') ||
    gender !== (user.gender || '') ||
    birthDate !== (user.birthDate || '') ||
    avatar !== (user.avatar || '');

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!hasChanges || saving) return;
    const avatarChanged = avatar !== (user.avatar || '');
    setSaving(true);
    setSaveError('');
    try {
      if (updateProfile) {
        await updateProfile({ name, username, bio, phone, gender, birthDate, avatar });
      }
      setSaved(true);
      showQuickToast(
        avatarChanged && avatar
          ? 'Foto profil & perubahan berhasil disimpan'
          : avatarChanged && !avatar
          ? 'Foto profil dihapus & perubahan disimpan'
          : 'Perubahan profil berhasil disimpan'
      );
      setTimeout(() => setSaved(false), 1800);
    } catch (err) {
      setSaveError(err?.message || 'Gagal menyimpan perubahan. Coba lagi.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyUserId = async () => {
    try {
      await navigator.clipboard.writeText(String(userIdDisplay));
      showQuickToast('User ID berhasil disalin');
    } catch {
      showQuickToast(`User ID: ${userIdDisplay}`);
    }
  };

  const openNewAddressForm = () => {
    setAddrForm({
      id: '',
      label: 'Rumah',
      name: user.name || '',
      phone: user.phone || '',
      address: '',
      city: '',
      postalCode: '',
      isPrimary: addresses.length === 0
    });
    setAddrError('');
    setShowAddrForm(true);
  };

  const openEditAddressForm = (addr) => {
    setAddrForm({
      id: addr.id,
      label: addr.label || 'Rumah',
      name: addr.name || '',
      phone: addr.phone || '',
      address: addr.address || '',
      city: addr.city || '',
      postalCode: addr.postalCode || '',
      isPrimary: Boolean(addr.isPrimary)
    });
    setAddrError('');
    setShowAddrForm(true);
  };

  const handleDetectGps = () => {
    if (!navigator.geolocation) {
      setAddrError('Browser tidak mendukung deteksi lokasi GPS.');
      return;
    }
    setGpsLoading(true);
    setAddrError('');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude } = pos.coords;
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&accept-language=id`
          );
          if (!res.ok) throw new Error('Gagal membaca alamat dari koordinat GPS.');
          const data = await res.json();
          const formatted = formatNominatimAddress(data);
          setAddrForm((prev) => ({
            ...prev,
            address: formatted.address || prev.address,
            city: formatted.city || prev.city,
            postalCode: formatted.postalCode || prev.postalCode
          }));
          showQuickToast('Alamat GPS berhasil dideteksi');
        } catch (err) {
          setAddrError(err?.message || 'Gagal mendeteksi alamat dari GPS.');
        } finally {
          setGpsLoading(false);
        }
      },
      () => {
        setGpsLoading(false);
        setAddrError('Izin lokasi ditolak. Aktifkan izin lokasi di browser atau isi alamat manual.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSaveAddress = async (e) => {
    e.preventDefault();
    if (addrBusy) return;
    if (!addrForm.name.trim() || !addrForm.phone.trim() || !addrForm.address.trim() || !addrForm.city.trim()) {
      setAddrError('Nama penerima, nomor HP, alamat lengkap, dan kota wajib diisi.');
      return;
    }
    setAddrBusy(true);
    setAddrError('');
    try {
      const zoneId = detectShippingZoneId({ city: addrForm.city });
      const nextList = await saveAddressApi(user.id, { ...addrForm, zoneId });
      setAddresses(nextList);
      setShowAddrForm(false);
      showQuickToast(addrForm.id ? 'Alamat berhasil diperbarui' : 'Alamat baru berhasil disimpan');
    } catch (err) {
      setAddrError(err?.message || 'Gagal menyimpan alamat.');
    } finally {
      setAddrBusy(false);
    }
  };

  const handleSetPrimaryAddress = async (id) => {
    try {
      const nextList = await setPrimaryAddressApi(user.id, id);
      setAddresses(nextList);
      showQuickToast('Alamat utama berhasil diperbarui');
    } catch {
      showQuickToast('Gagal mengubah alamat utama');
    }
  };

  const handleDeleteAddress = async (id) => {
    try {
      const nextList = await deleteAddressApi(user.id, id);
      setAddresses(nextList);
      showQuickToast('Alamat berhasil dihapus');
    } catch {
      showQuickToast('Gagal menghapus alamat');
    }
  };

  const handleSavePassword = async (e) => {
    e.preventDefault();
    if (passBusy) return;
    setPassError('');
    if (newPassword.length < 8) {
      setPassError('Password baru minimal 8 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPassError('Konfirmasi password tidak cocok.');
      return;
    }
    setPassBusy(true);
    try {
      const res = await setAccountPassword({
        currentPassword: user.hasPassword ? currentPassword : '',
        newPassword
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showQuickToast(res?.message || 'Password berhasil disimpan');
    } catch (err) {
      setPassError(err?.message || 'Gagal menyimpan password.');
      triggerHaptic('error');
    } finally {
      setPassBusy(false);
    }
  };

  const handleTogglePersonalized = () => {
    const next = !personalizedRecs;
    setPersonalizedRecs(next);
    try {
      localStorage.setItem(`techcare_privacy_recs_${user.id}`, String(next));
    } catch {
      // ignore storage quota errors
    }
    showQuickToast(next ? 'Rekomendasi dipersonalisasi diaktifkan' : 'Rekomendasi dipersonalisasi dimatikan');
  };

  const viewTitles = {
    menu: 'Informasi akun',
    profile: 'Profil',
    addresses: 'Alamat Anda',
    security: 'Keamanan & Password',
    privacy: 'Privasi'
  };

  const card = (
    <div
      className={
        asPage
          ? 'max-w-xl mx-auto bg-white rounded-[24px] shadow-[0_1px_4px_rgba(0,0,0,0.06)] ring-1 ring-black/[0.05] flex flex-col overflow-visible'
          : 'relative w-full sm:max-w-[440px] max-h-[90vh] bg-white rounded-t-[28px] sm:rounded-[28px] shadow-2xl flex flex-col overflow-hidden'
      }
      role={asPage ? undefined : 'dialog'}
      aria-modal={asPage ? undefined : 'true'}
      aria-label="Informasi Akun TechCare"
    >
      {/* Header */}
      <div className="px-6 pt-5 pb-4 border-b border-[#E5E5EA] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          {(asPage || view !== 'menu') && (
            <button
              type="button"
              onClick={() => (view !== 'menu' ? setView('menu') : onClose())}
              aria-label="Kembali"
              className="w-9 h-9 rounded-full bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[#1D1D1F] flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <ChevronLeft size={18} />
            </button>
          )}
          <h2 className="text-[17px] font-semibold text-[#1D1D1F] truncate">{viewTitles[view]}</h2>
        </div>
        {!asPage && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="w-9 h-9 rounded-full bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[#1D1D1F] flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X size={16} />
          </button>
        )}
      </div>

      {/* Body */}
      <div className={asPage ? 'px-6 py-5 space-y-5' : 'flex-1 overflow-y-auto px-6 py-5 space-y-5'}>
        {/* VIEW 1: INFORMASI AKUN HUB */}
        {view === 'menu' && (
          <>
            <div className="flex flex-col items-center text-center pt-1 pb-2 space-y-2.5">
              <button
                type="button"
                onClick={() => setShowPhotoSheet(true)}
                className="relative group w-20 h-20 cursor-pointer"
                aria-label="Ubah foto profil"
              >
                <span className="w-20 h-20 rounded-full bg-[#1D1D1F] text-white flex items-center justify-center text-[24px] font-semibold overflow-hidden shadow-sm">
                  {avatar ? (
                    <img src={avatar} alt={name || user.name} className="w-full h-full object-cover" />
                  ) : (
                    (name || user.name || 'U')[0].toUpperCase()
                  )}
                </span>
                <span className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-white text-[#1D1D1F] shadow-md ring-1 ring-black/10 flex items-center justify-center group-hover:bg-[#F5F5F7] transition-colors">
                  <Camera size={13} strokeWidth={2} />
                </span>
              </button>
              <div>
                <p className="text-[17px] font-semibold text-[#1D1D1F]">{user.name}</p>
                <p className="text-[13px] text-[#6E6E73]">
                  {user.email} · {isAdmin ? 'Administrator' : 'Pembeli'}
                </p>
              </div>
            </div>

            <div className="rounded-[18px] bg-[#F5F5F7] divide-y divide-[#E5E5EA] overflow-hidden">
              <button
                type="button"
                onClick={() => setView('profile')}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#ECECF0] transition-colors cursor-pointer text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <UserIcon size={17} className="text-[#1D1D1F] shrink-0" />
                  <span className="text-[15px] font-medium text-[#1D1D1F]">Profil</span>
                </div>
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[13px] text-[#6E6E73] truncate max-w-[140px]">{user.name}</span>
                  <ChevronRight size={16} className="text-[#86868B] shrink-0" />
                </div>
              </button>

              {!isAdmin && (
                <button
                  type="button"
                  onClick={() => setView('addresses')}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#ECECF0] transition-colors cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <MapPin size={17} className="text-[#1D1D1F] shrink-0" />
                    <span className="text-[15px] font-medium text-[#1D1D1F]">Alamat</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[13px] text-[#6E6E73]">
                      {loadingAddr ? 'Memuat...' : `${addresses.length} tersimpan`}
                    </span>
                    <ChevronRight size={16} className="text-[#86868B]" />
                  </div>
                </button>
              )}

              <button
                type="button"
                onClick={() => setView('security')}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#ECECF0] transition-colors cursor-pointer text-left"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Lock size={17} className="text-[#1D1D1F] shrink-0" />
                  <span className="text-[15px] font-medium text-[#1D1D1F]">Keamanan & Password</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`text-[12px] font-medium px-2 py-0.5 rounded-full ${
                      user.hasPassword
                        ? 'bg-[#1D7F3E]/10 text-[#1D7F3E]'
                        : 'bg-[#0071E3]/10 text-[#0071E3]'
                    }`}
                  >
                    {user.hasPassword ? 'Password aktif' : 'Atur password'}
                  </span>
                  <ChevronRight size={16} className="text-[#86868B]" />
                </div>
              </button>

              {!isAdmin && (
                <button
                  type="button"
                  onClick={() => setView('privacy')}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-[#ECECF0] transition-colors cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <SlidersHorizontal size={17} className="text-[#1D1D1F] shrink-0" />
                    <span className="text-[15px] font-medium text-[#1D1D1F]">Privasi</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[13px] text-[#6E6E73]">
                      {personalizedRecs ? 'Dipersonalisasi' : 'Standar'}
                    </span>
                    <ChevronRight size={16} className="text-[#86868B]" />
                  </div>
                </button>
              )}
            </div>

            {isAdmin && onGoAdmin && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onGoAdmin();
                }}
                className="w-full h-[44px] rounded-[980px] bg-[#1D1D1F] hover:bg-[#333336] text-white text-[14px] font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <ShieldCheck size={16} />
                <span>Buka Dashboard Admin</span>
              </button>
            )}
          </>
        )}

        {/* VIEW 2: PROFIL */}
        {view === 'profile' && (
          <form onSubmit={handleSaveProfile} className="space-y-6">
            <div className="flex flex-col items-center gap-2">
              <div className="w-20 h-20 rounded-full bg-[#1D1D1F] text-white flex items-center justify-center text-[24px] font-semibold overflow-hidden">
                {avatar ? (
                  <img src={avatar} alt={name || user.name} className="w-full h-full object-cover" />
                ) : (
                  (name || user.name || 'U')[0].toUpperCase()
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowPhotoSheet(true)}
                  className="text-[13px] font-medium text-[#0071E3] hover:underline cursor-pointer"
                >
                  Ubah foto profil
                </button>
                {avatar !== (user.avatar || '') && (
                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-[#0071E3]/10 text-[#0071E3]">
                    Belum disimpan
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="text-[14px] font-semibold text-[#1D1D1F]">Info profil</h3>
              <div className="rounded-[16px] bg-[#F5F5F7] divide-y divide-[#E5E5EA] px-4">
                <label className="flex items-center justify-between gap-3 py-2.5 text-[14px]">
                  <span className="text-[#6E6E73] shrink-0 w-28">Nama</span>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Nama lengkap"
                    style={{ outline: 'none', border: 'none', boxShadow: 'none' }}
                    className="tc-plain-input w-full text-right appearance-none bg-transparent text-[#1D1D1F] placeholder:text-[#86868B]"
                  />
                </label>
                <label className="flex items-center justify-between gap-3 py-2.5 text-[14px]">
                  <span className="text-[#6E6E73] shrink-0 w-28">Nama pengguna</span>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="username"
                    style={{ outline: 'none', border: 'none', boxShadow: 'none' }}
                    className="tc-plain-input w-full text-right appearance-none bg-transparent text-[#1D1D1F] placeholder:text-[#86868B]"
                  />
                </label>
                <label className="flex items-center justify-between gap-3 py-2.5 text-[14px]">
                  <span className="text-[#6E6E73] shrink-0 w-28">Bio</span>
                  <input
                    type="text"
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Tulis bio tentangmu"
                    style={{ outline: 'none', border: 'none', boxShadow: 'none' }}
                    className="tc-plain-input w-full text-right appearance-none bg-transparent text-[#1D1D1F] placeholder:text-[#86868B]"
                  />
                </label>
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="text-[14px] font-semibold text-[#1D1D1F]">Info pribadi</h3>
              <div className="rounded-[16px] bg-[#F5F5F7] divide-y divide-[#E5E5EA] px-4">
                <div className="flex items-center justify-between gap-3 py-2.5 text-[14px]">
                  <span className="text-[#6E6E73] shrink-0 w-28">User ID</span>
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[#6E6E73] tabular-nums truncate">{userIdDisplay}</span>
                    <button
                      type="button"
                      onClick={handleCopyUserId}
                      aria-label="Salin User ID"
                      className="p-1 rounded-md text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-[#E8E8ED] cursor-pointer"
                    >
                      <Copy size={14} />
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-3 py-2.5 text-[14px]">
                  <span className="text-[#6E6E73] shrink-0 w-28">Email</span>
                  <span className="text-[#6E6E73] truncate">{user.email}</span>
                </div>
                <label className="flex items-center justify-between gap-3 py-2.5 text-[14px]">
                  <span className="text-[#6E6E73] shrink-0 w-28">Nomor HP</span>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="081234567890"
                    style={{ outline: 'none', border: 'none', boxShadow: 'none' }}
                    className="tc-plain-input w-full text-right appearance-none bg-transparent text-[#1D1D1F] placeholder:text-[#86868B]"
                  />
                </label>
                <div className="flex items-center justify-between gap-3 py-2 text-[14px]">
                  <span className="text-[#6E6E73] shrink-0">Jenis kelamin</span>
                  <div className="inline-flex bg-[#E8E8ED] p-0.5 rounded-[8px]">
                    {['Laki-laki', 'Perempuan'].map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setGender(opt)}
                        className={`px-2.5 py-1 rounded-[6px] text-[12px] transition-all cursor-pointer ${
                          gender === opt
                            ? 'bg-white text-[#1D1D1F] font-medium shadow-xs'
                            : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="py-2.5 text-[14px]">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[#6E6E73] shrink-0 w-28">Tanggal lahir</span>
                    <button
                      type="button"
                      onClick={() => setShowDatePicker(true)}
                      className="inline-flex items-center justify-end gap-1.5 text-[14px] text-[#1D1D1F] hover:text-[#0071E3] cursor-pointer"
                    >
                      <span className={birthDate ? 'text-[#1D1D1F] tabular-nums' : 'text-[#86868B]'}>
                        {birthDate || 'Pilih tanggal'}
                      </span>
                      <Calendar size={14} className="text-[#86868B]" />
                    </button>
                  </div>
                  {showDatePicker && (() => {
                    const mNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
                    const parts = (birthDate || '14/11/2000').split('/');
                    const d = parts[0]?.padStart(2, '0') || '14';
                    const m = parts[1]?.padStart(2, '0') || '11';
                    const y = parts[2] || '2000';
                    const days = Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, '0')).map((v) => ({ value: v, label: v }));
                    const months = mNames.map((n, i) => ({ value: String(i + 1).padStart(2, '0'), label: n }));
                    const years = Array.from({ length: 76 }, (_, i) => String(2015 - i)).map((v) => ({ value: v, label: v }));
                    return (
                      <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/35 backdrop-blur-md p-0 sm:p-4">
                        <div className="w-full sm:max-w-sm bg-white rounded-t-[24px] sm:rounded-[24px] p-5 shadow-2xl">
                          <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#E5E5EA]">
                            <button
                              type="button"
                              onClick={() => setShowDatePicker(false)}
                              className="text-[14px] text-[#6E6E73] cursor-pointer"
                            >
                              Batal
                            </button>
                            <h3 className="text-[15px] font-semibold text-[#1D1D1F]">Tanggal lahir</h3>
                            <button
                              type="button"
                              onClick={() => {
                                setBirthDate(`${d}/${m}/${y}`);
                                setShowDatePicker(false);
                              }}
                              className="text-[14px] font-semibold text-[#0071E3] cursor-pointer"
                            >
                              Selesai
                            </button>
                          </div>
                          <div className="grid grid-cols-[72px_84px_1fr] gap-2">
                            <div className="h-44 overflow-y-auto rounded-2xl bg-[#F5F5F7] p-1 space-y-0.5">
                              {days.map((opt) => (
                                <button
                                  key={opt.value}
                                  type="button"
                                  onClick={() => setBirthDate(`${opt.value}/${m}/${y}`)}
                                  className={`w-full py-1.5 rounded-xl text-[13px] tabular-nums cursor-pointer ${
                                    d === opt.value ? 'bg-white text-[#0071E3] font-semibold shadow-sm' : 'text-[#1D1D1F]'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              ))}
                            </div>
                            <div className="h-44 overflow-y-auto rounded-2xl bg-[#F5F5F7] p-1 space-y-0.5">
                              {months.map((opt) => (
                                <button
                                  key={opt.value}
                                  type="button"
                                  onClick={() => setBirthDate(`${d}/${opt.value}/${y}`)}
                                  className={`w-full py-1.5 rounded-xl text-[13px] cursor-pointer ${
                                    m === opt.value ? 'bg-white text-[#0071E3] font-semibold shadow-sm' : 'text-[#1D1D1F]'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              ))}
                            </div>
                            <div className="h-44 overflow-y-auto rounded-2xl bg-[#F5F5F7] p-1 space-y-0.5">
                              {years.map((opt) => (
                                <button
                                  key={opt.value}
                                  type="button"
                                  onClick={() => setBirthDate(`${d}/${m}/${opt.value}`)}
                                  className={`w-full py-1.5 rounded-xl text-[13px] tabular-nums cursor-pointer ${
                                    y === opt.value ? 'bg-white text-[#0071E3] font-semibold shadow-sm' : 'text-[#1D1D1F]'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>

            {saveError && (
              <div className="p-3 rounded-[14px] bg-[#D70015]/10 text-[#D70015] text-[12px] text-center font-medium">
                {saveError}
              </div>
            )}

            <button
              type="submit"
              disabled={(!hasChanges && !saved) || saving}
              className={`w-full h-[44px] rounded-[980px] text-[14px] font-medium inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] ${
                saved
                  ? 'bg-[#1D7F3E] text-white shadow-sm'
                  : hasChanges && !saving
                  ? 'bg-[#0071E3] hover:bg-[#0077ED] text-white cursor-pointer shadow-xs'
                  : 'bg-[#E5E5EA] text-[#86868B] cursor-not-allowed'
              }`}
            >
              {saved ? (
                <>
                  <Check size={15} />
                  <span>Tersimpan</span>
                </>
              ) : saving ? (
                <span>Menyimpan...</span>
              ) : (
                <span>Simpan Perubahan</span>
              )}
            </button>
          </form>
        )}

        {/* VIEW 3: ALAMAT ANDA */}
        {view === 'addresses' && (
          <div className="space-y-4">
            {!showAddrForm ? (
              <>
                <button
                  type="button"
                  onClick={openNewAddressForm}
                  className="w-full px-4 py-3.5 rounded-[16px] bg-[#F5F5F7] hover:bg-[#ECECF0] flex items-center justify-between text-[14px] font-medium text-[#1D1D1F] transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Plus size={16} />
                    <span>Tambah alamat</span>
                  </span>
                  <ChevronRight size={16} className="text-[#86868B]" />
                </button>

                {loadingAddr ? (
                  <p className="text-[13px] text-[#6E6E73] text-center py-6">Memuat daftar alamat...</p>
                ) : addresses.length === 0 ? (
                  <div className="p-6 rounded-[18px] bg-[#F5F5F7] text-center space-y-2">
                    <MapPin size={24} className="mx-auto text-[#86868B]" />
                    <p className="text-[14px] font-medium text-[#1D1D1F]">Belum ada alamat tersimpan</p>
                    <p className="text-[12px] text-[#6E6E73]">
                      Tambahkan alamat utama atau deteksi otomatis lewat GPS agar checkout lebih cepat.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {addresses.map((addr) => (
                      <div
                        key={addr.id}
                        className={`p-4 rounded-[18px] border transition-colors ${
                          addr.isPrimary
                            ? 'bg-white border-[#1D1D1F]'
                            : 'bg-[#F5F5F7] border-transparent'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[14px] font-semibold text-[#1D1D1F]">{addr.name}</span>
                              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#E8E8ED] text-[#424245]">
                                {addr.label || 'Rumah'}
                              </span>
                              {addr.isPrimary && (
                                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#1D1D1F] text-white">
                                  Utama
                                </span>
                              )}
                            </div>
                            <p className="text-[13px] text-[#6E6E73] tabular-nums">{maskPhone(addr.phone)}</p>
                            <p className="text-[13px] text-[#424245] leading-relaxed">{addr.address}</p>
                            <p className="text-[12px] text-[#6E6E73]">
                              {addr.city}
                              {addr.postalCode ? ` · ${addr.postalCode}` : ''}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => openEditAddressForm(addr)}
                            className="text-[13px] font-medium text-[#0071E3] hover:underline inline-flex items-center gap-1 shrink-0 cursor-pointer"
                          >
                            <Pencil size={13} />
                            <span>Edit</span>
                          </button>
                        </div>

                        <div className="flex items-center gap-3 mt-3 pt-2.5 border-t border-[#E5E5EA]">
                          {!addr.isPrimary && (
                            <button
                              type="button"
                              onClick={() => handleSetPrimaryAddress(addr.id)}
                              className="text-[12px] font-medium text-[#1D1D1F] hover:text-[#0071E3] cursor-pointer"
                            >
                              Jadikan Utama
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteAddress(addr.id)}
                            className="text-[12px] font-medium text-[#D70015] hover:opacity-75 inline-flex items-center gap-1 ml-auto cursor-pointer"
                          >
                            <Trash2 size={13} />
                            <span>Hapus</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <form onSubmit={handleSaveAddress} className="space-y-3.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-[14px] font-semibold text-[#1D1D1F]">
                    {addrForm.id ? 'Ubah Alamat' : 'Tambah Alamat Baru'}
                  </h3>
                  <button
                    type="button"
                    onClick={handleDetectGps}
                    disabled={gpsLoading}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[980px] bg-[#0071E3]/10 text-[#0071E3] text-[12px] font-medium hover:bg-[#0071E3]/15 cursor-pointer disabled:opacity-50"
                  >
                    <Navigation size={13} />
                    <span>{gpsLoading ? 'Mendeteksi...' : 'GPS Otomatis'}</span>
                  </button>
                </div>

                {addrError && (
                  <div className="p-3 rounded-[12px] bg-[#D70015]/10 text-[#D70015] text-[12px] font-medium">
                    {addrError}
                  </div>
                )}

                <div className="flex gap-2">
                  {['Rumah', 'Kantor', 'Kost'].map((lbl) => (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => setAddrForm((p) => ({ ...p, label: lbl }))}
                      className={`px-3 py-1.5 rounded-[980px] text-[12px] font-medium cursor-pointer transition-colors ${
                        addrForm.label === lbl
                          ? 'bg-[#1D1D1F] text-white'
                          : 'bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F]'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                <input
                  type="text"
                  required
                  value={addrForm.name}
                  onChange={(e) => setAddrForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Nama penerima"
                  className="w-full h-[42px] px-3.5 rounded-[12px] bg-[#F5F5F7] text-[14px] text-[#1D1D1F] focus:outline-none focus:ring-2 focus:ring-[#0071E3]"
                />
                <input
                  type="tel"
                  required
                  value={addrForm.phone}
                  onChange={(e) => setAddrForm((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="Nomor HP penerima (mis. 081234567890)"
                  className="w-full h-[42px] px-3.5 rounded-[12px] bg-[#F5F5F7] text-[14px] text-[#1D1D1F] focus:outline-none focus:ring-2 focus:ring-[#0071E3]"
                />
                <textarea
                  rows={2}
                  required
                  value={addrForm.address}
                  onChange={(e) => setAddrForm((p) => ({ ...p, address: e.target.value }))}
                  placeholder="Nama jalan, nomor rumah, RT/RW, patokan"
                  className="w-full p-3.5 rounded-[12px] bg-[#F5F5F7] text-[14px] text-[#1D1D1F] focus:outline-none focus:ring-2 focus:ring-[#0071E3] resize-none"
                />
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    required
                    value={addrForm.city}
                    onChange={(e) => setAddrForm((p) => ({ ...p, city: e.target.value }))}
                    placeholder="Kota / Kabupaten"
                    className="w-full h-[42px] px-3.5 rounded-[12px] bg-[#F5F5F7] text-[14px] text-[#1D1D1F] focus:outline-none focus:ring-2 focus:ring-[#0071E3]"
                  />
                  <input
                    type="text"
                    value={addrForm.postalCode}
                    onChange={(e) => setAddrForm((p) => ({ ...p, postalCode: e.target.value }))}
                    placeholder="Kode pos"
                    className="w-full h-[42px] px-3.5 rounded-[12px] bg-[#F5F5F7] text-[14px] text-[#1D1D1F] focus:outline-none focus:ring-2 focus:ring-[#0071E3]"
                  />
                </div>
                <label className="flex items-center gap-2 text-[13px] text-[#424245] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={addrForm.isPrimary}
                    onChange={(e) => setAddrForm((p) => ({ ...p, isPrimary: e.target.checked }))}
                    className="rounded border-[#D2D2D7]"
                  />
                  <span>Jadikan alamat utama</span>
                </label>

                <div className="flex gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowAddrForm(false)}
                    className="flex-1 h-[42px] rounded-[980px] bg-[#F5F5F7] text-[#1D1D1F] text-[14px] font-medium cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={addrBusy}
                    className="flex-1 h-[42px] rounded-[980px] bg-[#0071E3] hover:bg-[#0077ED] text-white text-[14px] font-medium cursor-pointer disabled:opacity-50"
                  >
                    {addrBusy ? 'Menyimpan...' : 'Simpan Alamat'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* VIEW 4: KEAMANAN & PASSWORD */}
        {view === 'security' && (
          <form onSubmit={handleSavePassword} className="space-y-4">
            <div className="p-4 rounded-[16px] bg-[#F5F5F7] space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[13px] text-[#6E6E73]">Metode masuk utama</span>
                <span className="text-[13px] font-semibold text-[#1D1D1F]">
                  {PROVIDER_LABELS[user.authProvider] || 'Password'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[13px] text-[#6E6E73]">Status password</span>
                <span
                  className={`text-[12px] font-medium px-2 py-0.5 rounded-full ${
                    user.hasPassword ? 'bg-[#1D7F3E]/10 text-[#1D7F3E]' : 'bg-[#0071E3]/10 text-[#0071E3]'
                  }`}
                >
                  {user.hasPassword ? 'Sudah diatur' : 'Belum dibuat'}
                </span>
              </div>
            </div>

            {!user.hasPassword && (
              <p className="text-[13px] text-[#424245] leading-relaxed">
                Akun Anda terdaftar melalui <strong>{PROVIDER_LABELS[user.authProvider] || 'Google / Email OTP'}</strong>.
                Buat password di bawah ini agar Anda juga bisa masuk melalui tab <strong>Password</strong>.
              </p>
            )}

            {passError && (
              <div className="p-3 rounded-[12px] bg-[#D70015]/10 text-[#D70015] text-[12px] font-medium">
                {passError}
              </div>
            )}

            {user.hasPassword && (
              <div>
                <label className="block text-[13px] font-medium text-[#1D1D1F] mb-1.5">
                  Password Saat Ini
                </label>
                <input
                  type={showPassFields ? 'text' : 'password'}
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Masukkan password saat ini"
                  className="w-full h-[44px] px-3.5 rounded-[12px] bg-[#F5F5F7] text-[14px] text-[#1D1D1F] focus:outline-none focus:ring-2 focus:ring-[#0071E3]"
                />
              </div>
            )}

            <div>
              <label className="block text-[13px] font-medium text-[#1D1D1F] mb-1.5">
                Password Baru
              </label>
              <div className="relative">
                <input
                  type={showPassFields ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimal 8 karakter"
                  className="w-full h-[44px] pl-3.5 pr-10 rounded-[12px] bg-[#F5F5F7] text-[14px] text-[#1D1D1F] focus:outline-none focus:ring-2 focus:ring-[#0071E3]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassFields((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#86868B] hover:text-[#1D1D1F] cursor-pointer"
                  aria-label="Tampilkan password"
                >
                  {showPassFields ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[13px] font-medium text-[#1D1D1F] mb-1.5">
                Konfirmasi Password Baru
              </label>
              <input
                type={showPassFields ? 'text' : 'password'}
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Ketik ulang password baru"
                className="w-full h-[44px] px-3.5 rounded-[12px] bg-[#F5F5F7] text-[14px] text-[#1D1D1F] focus:outline-none focus:ring-2 focus:ring-[#0071E3]"
              />
            </div>

            <button
              type="submit"
              disabled={passBusy}
              className="w-full h-[44px] rounded-[980px] bg-[#0071E3] hover:bg-[#0077ED] text-white text-[14px] font-medium cursor-pointer disabled:opacity-50"
            >
              {passBusy
                ? 'Menyimpan...'
                : user.hasPassword
                ? 'Perbarui Password'
                : 'Simpan Password'}
            </button>

            {apiMode === 'api' && (
              <div className="pt-3 border-t border-[#E5E5EA] space-y-2.5">
                <h3 className="text-[13px] font-semibold text-[#1D1D1F]">Riwayat Login & Perangkat</h3>
                {loadingHistory ? (
                  <p className="text-[12px] text-[#6E6E73]">Memuat aktivitas perangkat...</p>
                ) : loginHistory.length === 0 ? (
                  <p className="text-[12px] text-[#6E6E73]">Belum ada catatan aktivitas login.</p>
                ) : (
                  <div className="rounded-[14px] bg-[#F5F5F7] divide-y divide-[#E5E5EA] px-3.5">
                    {loginHistory.slice(0, 5).map((item) => (
                      <div key={item.id} className="py-2.5 flex items-center justify-between gap-2 text-[12px]">
                        <div className="min-w-0">
                          <p className="font-medium text-[#1D1D1F] truncate">
                            {item.device_summary || 'Perangkat Web'}
                          </p>
                          <p className="text-[#6E6E73] truncate">
                            {item.action} {item.ip_address ? `· ${item.ip_address}` : ''}
                          </p>
                        </div>
                        <span className="text-[11px] text-[#86868B] shrink-0 tabular-nums">
                          {new Date(item.created_at).toLocaleDateString('id-ID', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </form>
        )}

        {/* VIEW 5: PRIVASI */}
        {view === 'privacy' && (
          <div className="space-y-4">
            <div className="p-4 rounded-[18px] bg-[#F5F5F7] flex items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-[14px] font-medium text-[#1D1D1F]">
                  Rekomendasi Produk yang Dipersonalisasi
                </p>
                <p className="text-[12px] text-[#6E6E73] leading-relaxed">
                  Gunakan riwayat penelusuran & wishlist akun Anda untuk menampilkan perangkat dan upgrade yang paling relevan.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={personalizedRecs}
                onClick={handleTogglePersonalized}
                className={`relative inline-flex h-7 w-12 shrink-0 rounded-full transition-colors cursor-pointer ${
                  personalizedRecs ? 'bg-[#34C759]' : 'bg-[#D2D2D7]'
                }`}
              >
                <span
                  className={`inline-block h-6 w-6 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
                    personalizedRecs ? 'translate-x-5.5' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>

            <div className="p-4 rounded-[18px] bg-[#F5F5F7] space-y-3">
              <div className="space-y-1">
                <p className="text-[14px] font-medium text-[#D70015]">Hapus Akun Permanen</p>
                <p className="text-[12px] text-[#6E6E73] leading-relaxed">
                  {user?.role === 'admin'
                    ? 'Akun Administrator tidak dapat dihapus sendiri demi menjaga akses sistem.'
                    : 'Menghapus akun akan menghapus data profil & alamat tersimpan secara permanen. Riwayat transaksi tetap terjaga untuk keperluan garansi.'}
                </p>
              </div>
              {user?.role !== 'admin' && !showDeleteConfirm && (
                <button
                  type="button"
                  onClick={() => {
                    setShowDeleteConfirm(true);
                    setDeleteConfirmText('');
                    setDeleteAccountError('');
                  }}
                  className="px-4 py-2 rounded-full bg-white text-[#D70015] text-[13px] font-medium ring-1 ring-[#D70015]/25 hover:bg-[#FF3B30]/5 transition-colors cursor-pointer"
                >
                  Hapus Akun Saya
                </button>
              )}
              {user?.role !== 'admin' && showDeleteConfirm && (
                <div className="space-y-2.5 pt-1">
                  <input
                    type="text"
                    placeholder='Ketik "HAPUS" untuk konfirmasi'
                    value={deleteConfirmText}
                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                    className="tc-input bg-white text-[13px]"
                  />
                  {deleteAccountError && (
                    <p className="text-[12px] text-[#D70015]">{deleteAccountError}</p>
                  )}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowDeleteConfirm(false)}
                      className="flex-1 h-9 rounded-full bg-white text-[#1D1D1F] text-[13px] font-medium cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      disabled={deletingAccount || deleteConfirmText.trim().toUpperCase() !== 'HAPUS'}
                      onClick={async () => {
                        setDeletingAccount(true);
                        setDeleteAccountError('');
                        const res = await deleteAccount();
                        setDeletingAccount(false);
                        if (res.success) {
                          triggerHaptic('success');
                          onClose();
                        } else {
                          triggerHaptic('error');
                          setDeleteAccountError(res.error || 'Gagal menghapus akun.');
                        }
                      }}
                      className="flex-1 h-9 rounded-full bg-[#D70015] text-white text-[13px] font-medium disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                    >
                      {deletingAccount ? 'Menghapus...' : 'Konfirmasi Hapus'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Footer Logout */}
      <div className="px-6 py-3.5 border-t border-[#E5E5EA] flex justify-center shrink-0">
        <button
          type="button"
          onClick={() => {
            logout();
            onClose();
          }}
          className="inline-flex items-center gap-2 py-1 text-[15px] font-medium text-[#D70015] hover:opacity-75 transition-opacity cursor-pointer"
        >
          <LogOut size={16} strokeWidth={1.9} />
          <span>Keluar</span>
        </button>
      </div>

      {showPhotoSheet && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/35 backdrop-blur-md p-0 sm:p-4">
          <div className="w-full sm:max-w-sm bg-white rounded-t-[24px] sm:rounded-[24px] p-5 pb-8 shadow-2xl space-y-2">
            <div className="flex items-center justify-between border-b border-[#E5E5EA] pb-3 mb-2">
              <h3 className="text-[16px] font-semibold text-[#1D1D1F]">Foto profil</h3>
              <button
                type="button"
                onClick={() => setShowPhotoSheet(false)}
                className="w-8 h-8 rounded-full bg-[#F5F5F7] flex items-center justify-center text-[#1D1D1F] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <button
              type="button"
              onClick={openLiveCamera}
              className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-[#F5F5F7] text-[15px] text-[#1D1D1F] cursor-pointer text-left"
            >
              <Camera size={18} className="text-[#1D1D1F]" />
              <span>Ambil foto</span>
            </button>
            <label className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-[#F5F5F7] text-[15px] text-[#1D1D1F] cursor-pointer">
              <ImageIcon size={18} className="text-[#1D1D1F]" />
              <span>Unggah foto</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const r = new FileReader();
                  r.onloadend = () => {
                    const img = new Image();
                    img.onload = () => {
                      const maxW = 320;
                      const scale = img.width > maxW ? maxW / img.width : 1;
                      const c = document.createElement('canvas');
                      c.width = Math.round(img.width * scale);
                      c.height = Math.round(img.height * scale);
                      const ctx = c.getContext('2d');
                      if (ctx) {
                        ctx.drawImage(img, 0, 0, c.width, c.height);
                        setAvatar(c.toDataURL('image/jpeg', 0.8));
                      } else {
                        setAvatar(r.result);
                      }
                      setShowPhotoSheet(false);
                      setView('profile');
                    };
                    img.src = r.result;
                  };
                  r.readAsDataURL(f);
                }}
              />
            </label>
            {avatar && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setShowPhotoSheet(false);
                    setShowPhotoPreview(true);
                  }}
                  className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-[#F5F5F7] text-[15px] text-[#1D1D1F] cursor-pointer text-left"
                >
                  <Eye size={18} className="text-[#1D1D1F]" />
                  <span>Lihat foto</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAvatar('');
                    setShowPhotoSheet(false);
                    setView('profile');
                  }}
                  className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-[#FF3B30]/10 text-[15px] text-[#D70015] cursor-pointer text-left"
                >
                  <X size={18} className="text-[#D70015]" />
                  <span>Hapus foto</span>
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {showCameraModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-md p-4">
          <div className="w-full max-w-sm bg-white rounded-[24px] p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E5E5EA] pb-3">
              <h3 className="text-[16px] font-semibold text-[#1D1D1F]">Kamera Foto Profil</h3>
              <button
                type="button"
                onClick={stopCameraStream}
                className="w-8 h-8 rounded-full bg-[#F5F5F7] flex items-center justify-center text-[#1D1D1F] cursor-pointer"
                aria-label="Tutup kamera"
              >
                <X size={16} />
              </button>
            </div>
            {cameraError ? (
              <div className="p-4 rounded-2xl bg-[#FF3B30]/10 text-[#D70015] text-[13px]">
                {cameraError}
              </div>
            ) : (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full aspect-square object-cover rounded-[18px] bg-black -scale-x-100"
              />
            )}
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={stopCameraStream}
                className="flex-1 h-10 rounded-full bg-[#F5F5F7] text-[#1D1D1F] text-[14px] font-medium cursor-pointer"
              >
                Batal
              </button>
              {!cameraError && (
                <button
                  type="button"
                  onClick={() => {
                    const video = videoRef.current;
                    if (!video || !video.videoWidth) return;
                    const maxW = 320;
                    const scale = video.videoWidth > maxW ? maxW / video.videoWidth : 1;
                    const c = document.createElement('canvas');
                    c.width = Math.round(video.videoWidth * scale);
                    c.height = Math.round(video.videoHeight * scale);
                    const ctx = c.getContext('2d');
                    if (ctx) {
                      ctx.translate(c.width, 0);
                      ctx.scale(-1, 1);
                      ctx.drawImage(video, 0, 0, c.width, c.height);
                      setAvatar(c.toDataURL('image/jpeg', 0.8));
                    }
                    stopCameraStream();
                    setView('profile');
                  }}
                  className="flex-1 h-10 rounded-full bg-[#0071E3] hover:bg-[#0077ED] text-white text-[14px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Camera size={15} />
                  <span>Jepret Foto</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {showPhotoPreview && avatar && (
        <div
          onClick={() => setShowPhotoPreview(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-4"
        >
          <img src={avatar} alt="Preview Foto Profil" className="max-w-xs w-full rounded-[24px] shadow-2xl" />
        </div>
      )}

      <AnimatePresence>
        {saveToast && (
          <div className="fixed top-16 sm:top-20 inset-x-3 z-[60] pointer-events-none flex justify-center">
            <motion.div
              initial={{ opacity: 0, y: -14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.96 }}
              transition={{ duration: 0.2 }}
              className="pointer-events-auto inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-white/80 backdrop-blur-2xl backdrop-saturate-150 text-[#1D1D1F] text-[13px] font-medium shadow-[0_12px_36px_rgba(0,0,0,0.12)] ring-1 ring-black/[0.08] max-w-full sm:max-w-md"
            >
              <span className="w-5 h-5 rounded-full bg-[#34C759] text-white flex items-center justify-center shrink-0">
                <Check size={12} strokeWidth={2.5} />
              </span>
              <span className="truncate">{saveToast}</span>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );

  if (asPage) {
    return (
      <div className="min-h-[75vh] bg-[#F5F5F7] py-8 px-4 sm:px-6 pb-[calc(64px+env(safe-area-inset-bottom)+24px)]">
        {card}
      </div>
    );
  }

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-black/35 backdrop-blur-md"
        />
        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 24, scale: 0.98 }}
          transition={{ duration: 0.25, ease: [0.25, 0.1, 0.25, 1] }}
          className="relative w-full sm:max-w-[440px]"
        >
          {card}
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
