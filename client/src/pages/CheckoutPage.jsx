import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import AppleSelect from '../components/AppleSelect';
import { calculateOrderTotals } from '../utils/format.js';
import { triggerHaptic } from '../utils/haptics.js';
import {
  ArrowLeft,
  ArrowRight,
  Tag,
  X,
  Check,
  Copy,
  CreditCard,
  QrCode,
  User,
  Truck,
  Wrench,
  CheckCircle2,
  Upload,
  Package,
  MapPin,
  Clock,
  Info,
  ShoppingBag,
  AlertCircle,
  ShieldCheck,
  Navigation,
  Trash2,
  BookmarkPlus
} from 'lucide-react';
import {
  loadSavedAddresses,
  fetchAddressesApi,
  saveAddressApi,
  setPrimaryAddressApi,
  deleteAddressApi,
  formatNominatimAddress
} from '../utils/addresses';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { formatIDR, formatWeight } from '../utils/format';
import { isValidEmail, isValidPhone } from '../utils/security';
import {
  SHIPPING_ZONES,
  FREE_SHIPPING_THRESHOLD,
  calculateCartWeightGram,
  getBillableWeightKg,
  getShippingOptions
} from '../data/shipping';
import { validateDiscount, createOrder } from '../services/api';
import Reveal from '../components/Reveal';

export default function CheckoutPage({ onBackToCart, onBackToShop, onOrderCompleted }) {
  const { items, subtotal, clearCart } = useCart();
  const { user, isGuest, isAdmin, openAuthModal } = useAuth();

  const [currentStep, setCurrentStep] = useState(1);

  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [zoneId, setZoneId] = useState('jabodetabek');
  const [selectedCourierId, setSelectedCourierId] = useState('jne_reg');
  const [errors, setErrors] = useState({});
  const [checkoutToast, setCheckoutToast] = useState('');
  const toastTimerRef = useRef(null);

  const showCheckoutToast = (msg) => {
    setCheckoutToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setCheckoutToast(''), 4200);
  };

  const [savedAddresses, setSavedAddresses] = useState(() => loadSavedAddresses(user?.id));
  const [selectedAddressId, setSelectedAddressId] = useState(null);
  const [saveToBook, setSaveToBook] = useState(false);
  const [addressLabel, setAddressLabel] = useState('Rumah');
  const [saveAsPrimary, setSaveAsPrimary] = useState(false);
  const [gpsStatus, setGpsStatus] = useState('idle');
  const [gpsMessage, setGpsMessage] = useState('');
  const [showGpsPrompt, setShowGpsPrompt] = useState(false);
  const addressRef = useRef(address);
  addressRef.current = address;

  useEffect(() => {
    if (currentStep !== 1 || items.length === 0) return;
    try {
      if (sessionStorage.getItem('techcare_gps_prompted')) return;
    } catch {
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;

    let cancelled = false;
    const checkPermission = async () => {
      try {
        if (navigator.permissions?.query) {
          const status = await navigator.permissions.query({ name: 'geolocation' });
          if (cancelled) return;
          if (status.state === 'granted') {
            try { sessionStorage.setItem('techcare_gps_prompted', '1'); } catch {}
            if (!user?.id && !addressRef.current) handleDetectGps();
            return;
          }
          if (status.state === 'denied') return;
        }
        if (!cancelled) setShowGpsPrompt(true);
      } catch {
        if (!cancelled) setShowGpsPrompt(true);
      }
    };
    checkPermission();
    return () => {
      cancelled = true;
    };
  }, [currentStep, items.length]);

  const applySavedAddress = (addr) => {
    if (!addr) return;
    setSelectedAddressId(addr.id);
    if (addr.name) setName(addr.name);
    if (addr.phone) setPhone(addr.phone);
    setAddress(addr.address || '');
    setCity(addr.city || '');
    setPostalCode(addr.postalCode || '');
    setZoneId(addr.zoneId || 'jabodetabek');
    setErrors({});
  };

  useEffect(() => {
    let cancelled = false;
    const localList = loadSavedAddresses(user?.id);
    setSavedAddresses(localList);
    const localPrimary = localList.find((a) => a.isPrimary) || localList[0];
    if (localPrimary && !addressRef.current) {
      applySavedAddress(localPrimary);
    }
    if (user) {
      setName((prev) => prev || user.name || '');
      setEmail((prev) => prev || user.email || '');
      setPhone((prev) => prev || user.phone || '');
      fetchAddressesApi(user.id).then((remoteList) => {
        if (cancelled) return;
        setSavedAddresses(remoteList);
        const primary = remoteList.find((a) => a.isPrimary) || remoteList[0];
        if (primary && !addressRef.current) {
          applySavedAddress(primary);
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, [user]);

  const [paymentMethod, setPaymentMethod] = useState('bank_transfer');
  const [uniqueCode] = useState(() => Math.floor(101 + Math.random() * 898));
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [appliedVoucher, setAppliedVoucher] = useState(null);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [voucherError, setVoucherError] = useState('');
  const [validatingVoucher, setValidatingVoucher] = useState(false);
  const [proofPreview, setProofPreview] = useState(null);
  const [paymentNotes, setPaymentNotes] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [showQrZoom, setShowQrZoom] = useState(false);
  const [copiedField, setCopiedField] = useState(null);

  const handleCopyValue = (field, value) => {
    navigator.clipboard?.writeText(String(value));
    setCopiedField(field);
    setTimeout(() => setCopiedField((prev) => (prev === field ? null : prev)), 2000);
  };

  const [actionStatus, setActionStatus] = useState('idle');
  const [completedOrder, setCompletedOrder] = useState(null);

  const totalWeightGram = useMemo(() => calculateCartWeightGram(items), [items]);
  const billableKg = useMemo(() => getBillableWeightKg(totalWeightGram), [totalWeightGram]);
  const shippingOptions = useMemo(
    () => getShippingOptions({ zoneId, totalWeightGram, subtotal }),
    [zoneId, totalWeightGram, subtotal]
  );

  const selectedCourier =
    shippingOptions.find((c) => c.id === selectedCourierId) || shippingOptions[0];
  const selectedZone =
    SHIPPING_ZONES.find((z) => z.id === zoneId) || SHIPPING_ZONES[0];

  const validateStep1 = () => {
    const errs = {};
    if (!name.trim() || name.trim().length < 2) errs.name = 'Nama lengkap penerima wajib diisi.';
    if (!isValidEmail(email)) errs.email = 'Alamat email tidak valid.';
    if (!isValidPhone(phone)) errs.phone = 'Nomor WhatsApp harus 9–15 digit angka.';
    if (!address.trim() || address.trim().length < 8)
      errs.address = 'Alamat lengkap pengiriman wajib diisi.';
    if (!city.trim()) errs.city = 'Kota / Kabupaten tujuan wajib diisi.';
    setErrors(errs);
    const firstKey = Object.keys(errs)[0];
    if (firstKey) {
      triggerHaptic('error');
      showCheckoutToast(errs[firstKey]);
      const el = document.getElementById(`checkout-field-${firstKey}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => el.focus({ preventScroll: true }), 220);
      }
      return false;
    }
    return true;
  };

  const handleNextStep1 = async (e) => {
    e.preventDefault();
    if (validateStep1()) {
      const norm = (v) => String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');
      const duplicate = !selectedAddressId
        ? savedAddresses.find(
            (a) =>
              norm(a.address) === norm(address) &&
              norm(a.city) === norm(city) &&
              norm(a.postalCode) === norm(postalCode)
          )
        : null;
      if (duplicate) {
        // Alamat sama persis sudah tersimpan: jangan buat kartu baru
        setSelectedAddressId(duplicate.id);
        setSaveToBook(false);
      } else if (saveToBook) {
        const nextList = await saveAddressApi(user?.id, {
          id: selectedAddressId || undefined,
          label: addressLabel || 'Alamat',
          name: name.trim(),
          phone: phone.trim(),
          address: address.trim(),
          city: city.trim(),
          postalCode: postalCode.trim(),
          zoneId,
          isPrimary: saveAsPrimary
        });
        setSavedAddresses(nextList);
        setSaveToBook(false);
      }
      setCurrentStep(2);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleSetPrimary = async (id) => {
    const nextList = await setPrimaryAddressApi(user?.id, id);
    setSavedAddresses(nextList);
  };

  const handleDeleteAddress = async (id) => {
    const nextList = await deleteAddressApi(user?.id, id);
    setSavedAddresses(nextList);
    if (selectedAddressId === id) {
      setSelectedAddressId(null);
    }
  };

  const applyReverseGeocode = async (latitude, longitude) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    let data;
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(
          latitude
        )}&lon=${encodeURIComponent(longitude)}&accept-language=id`,
        { signal: controller.signal }
      );
      if (!res.ok) throw new Error('Gagal membaca alamat dari koordinat.');
      data = await res.json();
    } finally {
      clearTimeout(timer);
    }
    const parsed = formatNominatimAddress(data);
    setSelectedAddressId(null);
    if (parsed.address) setAddress(parsed.address);
    if (parsed.city) setCity(parsed.city);
    if (parsed.postalCode) setPostalCode(parsed.postalCode);
    if (parsed.zoneId) setZoneId(parsed.zoneId);
    setSaveToBook(true);
    setGpsStatus('success');
    setGpsMessage('Lokasi terdeteksi. Lengkapi nomor rumah atau patokan.');
  };

  useEffect(() => {
    if (gpsStatus !== 'success') return undefined;
    const t = setTimeout(() => {
      setGpsStatus('idle');
      setGpsMessage('');
    }, 5000);
    return () => clearTimeout(t);
  }, [gpsStatus]);

  const gpsRunRef = useRef(0);

  const handleDetectGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('error');
      setGpsMessage('Browser tidak mendukung deteksi lokasi GPS.');
      return;
    }

    // Setiap klik memulai proses baru; proses lama yang masih menggantung diabaikan
    const runId = ++gpsRunRef.current;
    const isCurrent = () => gpsRunRef.current === runId;
    let finished = false;
    let failures = 0;
    let lastErr = null;

    setGpsStatus('loading');
    setGpsMessage('Mencari lokasi...');

    const fail = (err) => {
      if (finished || !isCurrent()) return;
      finished = true;
      clearTimeout(watchdog);
      setGpsStatus('error');
      if (err?.code === 1) {
        setGpsMessage('Izin lokasi browser ditolak. Klik ikon gembok di address bar lalu izinkan Lokasi.');
      } else if (err?.code === 3 || !err) {
        setGpsMessage('Lokasi tidak ditemukan. Coba lagi atau pilih alamat tersimpan.');
      } else {
        setGpsMessage('Browser tidak menerima koordinat dari perangkat (cek Windows Settings > Privacy > Location), atau pilih Alamat Tersimpan.');
      }
    };

    const onSuccess = async (pos) => {
      if (finished || !isCurrent()) return;
      finished = true;
      clearTimeout(watchdog);
      try {
        setGpsMessage('Mencari alamat...');
        await applyReverseGeocode(pos.coords.latitude, pos.coords.longitude);
      } catch {
        if (!isCurrent()) return;
        setGpsStatus('error');
        setGpsMessage('Koordinat ditemukan, tetapi gagal mengambil nama jalan. Silakan isi alamat secara manual.');
      }
    };

    const onError = (err) => {
      failures += 1;
      lastErr = err;
      if (err?.code === 1) {
        fail(err);
        return;
      }
      if (failures >= 2) fail(lastErr);
    };

    // Jalankan akurasi tinggi (GPS/HP) dan akurasi rendah (Wi-Fi/jaringan PC) bersamaan; yang pertama berhasil dipakai
    navigator.geolocation.getCurrentPosition(onSuccess, onError, {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 300000,
    });
    navigator.geolocation.getCurrentPosition(onSuccess, onError, {
      enableHighAccuracy: false,
      timeout: 12000,
      maximumAge: 600000,
    });

    // Pengaman: jangan pernah menggantung di "Mendeteksi..." lebih dari 15 detik
    const watchdog = setTimeout(() => fail(null), 15000);
  };

  const handleApplyVoucher = async (codeOverride = null) => {
    const code = (codeOverride ?? promoCodeInput).trim().toUpperCase();
    if (!code) return;
    setPromoCodeInput(code);
    setValidatingVoucher(true);
    setVoucherError('');

    const res = await validateDiscount(code, subtotal);
    setValidatingVoucher(false);

    if (res.success) {
      setAppliedVoucher(res.data);
      setDiscountAmount(res.data.nominalDiskon);
    } else {
      setVoucherError(res.error);
    }
  };

  const handleRemoveVoucher = () => {
    setAppliedVoucher(null);
    setDiscountAmount(0);
    setPromoCodeInput('');
    setVoucherError('');
  };

  // Re-hitung kupon otomatis jika subtotal berubah (mis. item di keranjang dikurangi)
  useEffect(() => {
    if (!appliedVoucher) return;
    if (subtotal < (appliedVoucher.minBelanja || 0)) {
      setAppliedVoucher(null);
      setDiscountAmount(0);
      setVoucherError(
        `Kupon ${appliedVoucher.kode} dilepas karena subtotal di bawah minimal belanja.`
      );
      return;
    }
    let nextPotong = 0;
    if (appliedVoucher.tipe === 'persen' || appliedVoucher.tipe === 'percent') {
      const pct = Math.min(100, Math.max(0, Number(appliedVoucher.nilai) || 0));
      nextPotong = Math.round((subtotal * pct) / 100);
      if (appliedVoucher.maksDiskon > 0 && nextPotong > appliedVoucher.maksDiskon) {
        nextPotong = appliedVoucher.maksDiskon;
      }
    } else {
      nextPotong = Math.max(0, Number(appliedVoucher.nilai) || 0);
    }
    setDiscountAmount(Math.min(nextPotong, subtotal));
  }, [subtotal, appliedVoucher]);

  const handleProofFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowed = new Set(['image/jpeg', 'image/png', 'image/webp']);
    if (!allowed.has(file.type)) {
      setSubmitError('Format file bukti bayar harus JPG, PNG, atau WebP.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setSubmitError('Ukuran file bukti bayar maksimal 4MB.');
      return;
    }
    setSubmitError('');
    const reader = new FileReader();
    reader.onloadend = () => setProofPreview(reader.result);
    reader.readAsDataURL(file);
  };

  const safeDiscount = Math.min(subtotal, Math.max(0, discountAmount));
  const finalTotal = calculateOrderTotals({
    subtotal,
    discount: safeDiscount,
    shippingCost: selectedCourier.cost,
    uniqueCode
  });

  const paymentMethodLabel =
    paymentMethod === 'qris'
      ? 'QRIS Statis (Unggah Bukti)'
      : paymentMethod === 'bank_mandiri'
      ? 'Transfer Bank Mandiri'
      : 'Transfer Bank BRI';

  const handleFinishOrder = async () => {
    if (items.length === 0) return;
    setSubmitError('');
    setActionStatus('processing');

    try {
      const payload = {
        customer: {
          nama: name,
          email,
          telepon: phone,
          alamat: address,
          kota: city,
          kodePos: postalCode
        },
        items,
        subtotal,
        diskon: discountAmount,
        kodeDiskon: appliedVoucher ? appliedVoucher.kode : null,
        ongkir: selectedCourier.cost,
        uniqueCode,
        totalWeightGram,
        shippingZone: selectedZone.label.split(' (')[0],
        shippingZoneId: zoneId,
        shippingNotes: '',
        courierId: selectedCourier.id,
        kurir: `${selectedCourier.label} (${selectedCourier.eta})`,
        total: finalTotal,
        paymentMethodKey: paymentMethod === 'qris' ? 'qris' : 'bank_transfer',
        metodeBayar: paymentMethodLabel,
        paymentProofUrl: proofPreview,
        paymentNotes
      };

      const res = await createOrder(payload);

      if (res.success) {
        triggerHaptic('success');
        setActionStatus('success');
        setCompletedOrder(res.data);
        clearCart();
        setTimeout(() => {
          setCurrentStep(3);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }, 300);
      } else {
        triggerHaptic('error');
        setActionStatus('idle');
        const errMsg = res.error || 'Gagal memproses pesanan. Periksa kembali keranjang Anda.';
        setSubmitError(errMsg);
        showCheckoutToast(errMsg);
        setTimeout(() => {
          const errEl = document.getElementById('checkout-submit-error');
          if (errEl) errEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 60);
      }
    } catch (err) {
      triggerHaptic('error');
      setActionStatus('idle');
      const errMsg = err?.message || 'Terjadi kesalahan saat memproses pesanan. Coba lagi.';
      setSubmitError(errMsg);
      showCheckoutToast(errMsg);
    }
  };

  const steps = [
    { num: 1, title: 'Alamat & Kurir' },
    { num: 2, title: 'Pembayaran' },
    { num: 3, title: 'Invoice' }
  ];

  if (isAdmin) {
    return (
      <div className="bg-white min-h-screen py-16 sm:py-24 flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-[#F5F5F7] rounded-[28px] p-8 sm:p-10 text-center space-y-5">
          <div className="w-14 h-14 mx-auto bg-white text-[#1D1D1F] rounded-full flex items-center justify-center">
            <User size={24} strokeWidth={1.6} />
          </div>
          <div className="space-y-1.5">
            <p className="text-[12px] font-medium text-[#6E6E73]">Mode Administrator</p>
            <h2 className="text-[24px] font-semibold tracking-[-0.025em] text-[#1D1D1F]">
              Checkout khusus akun Pembeli.
            </h2>
            <p className="text-[14px] text-[#6E6E73] leading-relaxed">
              Sesuai standar pemisahan hak akses (RBAC), akun Administrator tidak dapat melakukan transaksi pembelian untuk menghindari konflik audit.
            </p>
          </div>
          <button
            type="button"
            onClick={onBackToShop || onBackToCart}
            className="w-full h-[46px] rounded-[980px] bg-[#1D1D1F] hover:bg-[#333336] text-white text-[15px] font-normal transition-colors cursor-pointer"
          >
            Kembali ke Katalog
          </button>
        </div>
      </div>
    );
  }

  if (isGuest) {
    return (
      <div className="bg-white min-h-screen py-16 sm:py-24 flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-[#F5F5F7] rounded-[28px] p-8 sm:p-10 text-center space-y-5">
          <div className="w-14 h-14 mx-auto bg-white text-[#1D1D1F] rounded-full flex items-center justify-center">
            <User size={24} strokeWidth={1.6} />
          </div>
          <div className="space-y-1.5">
            <p className="text-[12px] font-medium text-[#6E6E73]">Checkout TechCare</p>
            <h2 className="text-[24px] font-semibold tracking-[-0.025em] text-[#1D1D1F]">
              Masuk untuk checkout lebih cepat.
            </h2>
            <p className="text-[14px] text-[#6E6E73] leading-relaxed">
              Masuk atau daftar akun buyer untuk menghitung ongkir, mengunggah bukti pembayaran, dan melacak resi secara real-time.
            </p>
          </div>
          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={() =>
                openAuthModal('login', 'Silakan masuk untuk melanjutkan proses checkout & pelacakan pesanan.')
              }
              className="w-full h-[46px] rounded-[980px] bg-[#0071E3] hover:bg-[#0077ED] text-white text-[15px] font-normal transition-colors cursor-pointer"
            >
              Masuk ke Akun
            </button>
            <button
              type="button"
              onClick={() =>
                openAuthModal('register', 'Daftar akun buyer baru untuk checkout dan lacak pesanan Anda.')
              }
              className="w-full h-[46px] rounded-[980px] bg-white hover:bg-[#E8E8ED] text-[#1D1D1F] text-[15px] font-normal transition-colors cursor-pointer"
            >
              Daftar Akun Baru
            </button>
            <button
              type="button"
              onClick={onBackToCart}
              className="text-[13px] font-medium text-[#0071E3] hover:underline block mx-auto pt-2 cursor-pointer"
            >
              ← Kembali ke Katalog
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (items.length === 0 && currentStep < 3) {
    return (
      <div className="bg-white min-h-screen py-16 sm:py-24 flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-[#F5F5F7] rounded-[28px] p-8 sm:p-10 text-center space-y-4">
          <div className="w-14 h-14 rounded-full bg-white text-[#1D1D1F] flex items-center justify-center mx-auto">
            <ShoppingBag size={24} strokeWidth={1.6} />
          </div>
          <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-[#1D1D1F]">
            Tas belanja kosong
          </h2>
          <p className="text-[14px] text-[#6E6E73] leading-relaxed">
            Tambahkan perangkat pilihan ke tas belanja terlebih dahulu sebelum melanjutkan checkout.
          </p>
          <button
            type="button"
            onClick={onBackToCart}
            className="h-[46px] px-7 rounded-[980px] bg-[#0071E3] hover:bg-[#0077ED] text-white text-[15px] font-normal transition-colors cursor-pointer"
          >
            Jelajahi Katalog
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white text-[#1D1D1F] pb-16">
      <AnimatePresence>
        {checkoutToast && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            className="fixed top-4 left-1/2 -translate-x-1/2 z-[120] max-w-[92vw] sm:max-w-md px-4 py-2.5 rounded-full bg-[#1D1D1F]/90 backdrop-blur-md text-white text-[13px] font-medium shadow-lg flex items-center gap-2"
          >
            <AlertCircle size={15} className="text-[#FF453A] shrink-0" />
            <span className="truncate">{checkoutToast}</span>
          </motion.div>
        )}
      </AnimatePresence>
      {/* 1. Full-Width Apple Header Band (#F5F5F7) */}
      <section className="w-full bg-[#F5F5F7] py-8 sm:py-12">
        <div className="max-w-[1140px] mx-auto px-4 sm:px-6 flex flex-col sm:flex-row sm:items-end justify-between gap-5">
          <div className="space-y-1">
            <p className="text-[13px] font-medium text-[#6E6E73]">Checkout TechCare</p>
            <h1 className="text-[28px] sm:text-[38px] font-semibold tracking-[-0.03em] leading-[1.08] text-[#1D1D1F]">
              Selesaikan Pesanan
            </h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {steps.map((st, i) => (
              <React.Fragment key={st.num}>
                <div className="flex items-center gap-2">
                  <span
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-[12px] font-semibold transition-all ${
                      currentStep === st.num
                        ? 'bg-[#0071E3] text-white'
                        : currentStep > st.num
                        ? 'bg-[#1D1D1F] text-white'
                        : 'bg-white text-[#86868B]'
                    }`}
                  >
                    {currentStep > st.num ? '✓' : st.num}
                  </span>
                  <span
                    className={`text-[13px] hidden sm:inline ${
                      currentStep >= st.num ? 'text-[#1D1D1F] font-medium' : 'text-[#86868B]'
                    }`}
                  >
                    {st.title}
                  </span>
                </div>
                {i < steps.length - 1 && (
                  <div
                    className={`w-6 sm:w-8 h-[2px] rounded-full ${
                      currentStep > st.num ? 'bg-[#0071E3]' : 'bg-[#D2D2D7]'
                    }`}
                  />
                )}
              </React.Fragment>
            ))}
          </div>
        </div>
      </section>

      <div className="max-w-[1140px] mx-auto px-4 sm:px-6 pt-8 sm:pt-10">
        {/* Main 2-Column Checkout Grid (1-column on step 3) */}
        <div className={currentStep < 3 ? 'grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start' : 'max-w-2xl mx-auto'}>
          {/* Left Form Panel */}
          <div
            className={`${
              currentStep < 3 ? 'lg:col-span-8' : ''
            } bg-[#F5F5F7] rounded-[24px] p-5 sm:p-8`}
          >
            <AnimatePresence mode="wait">
              {/* STEP 1 */}
              {currentStep === 1 && (
                <motion.div
                  key="step-1"
                  initial={{ opacity: 0, x: 14 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -14 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-6"
                >
                  <div className="border-b border-[#D2D2D7]/70 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] text-[#1D1D1F]">
                        Data Penerima &amp; Ekspedisi
                      </h2>
                      <p className="text-[13px] text-[#6E6E73] mt-0.5">
                        Pilih alamat tersimpan, deteksi otomatis via GPS, atau isi alamat baru.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleDetectGps}
                      disabled={gpsStatus === 'loading'}
                      className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 rounded-[980px] bg-white hover:bg-[#FAFAFC] text-[#0071E3] text-[13px] font-medium ring-1 ring-black/10 transition-all cursor-pointer disabled:opacity-60 shrink-0"
                    >
                      <Navigation size={15} className={gpsStatus === 'loading' ? 'animate-pulse' : ''} />
                      <span>{gpsStatus === 'loading' ? 'Mendeteksi GPS...' : 'Gunakan Lokasi GPS'}</span>
                    </button>
                  </div>

                  {gpsStatus !== 'idle' && gpsMessage && (
                    <div
                      role="status"
                      aria-live="polite"
                      className="flex items-center gap-3 px-4 py-3 rounded-[14px] bg-white ring-1 ring-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
                    >
                      <span
                        className={`shrink-0 w-6 h-6 rounded-full flex items-center justify-center ${
                          gpsStatus === 'success'
                            ? 'bg-[#34C759] text-white'
                            : gpsStatus === 'error'
                            ? 'bg-[#FF9F0A] text-white'
                            : 'bg-[#F5F5F7] text-[#0071E3]'
                        }`}
                      >
                        {gpsStatus === 'success' ? (
                          <Check size={14} strokeWidth={3} />
                        ) : gpsStatus === 'error' ? (
                          <span className="text-[13px] font-bold leading-none">!</span>
                        ) : (
                          <Navigation size={13} className="animate-pulse" />
                        )}
                      </span>
                      <p className="flex-1 min-w-0 text-[13px] leading-[1.35] text-[#1D1D1F]">{gpsMessage}</p>
                      {gpsStatus === 'error' && (
                        <button
                          type="button"
                          onClick={() => {
                            setGpsStatus('idle');
                            setGpsMessage('');
                          }}
                          aria-label="Tutup"
                          className="shrink-0 w-7 h-7 -mr-1 rounded-full flex items-center justify-center text-[#86868B] hover:bg-black/5 cursor-pointer"
                        >
                          <X size={14} />
                        </button>
                      )}
                    </div>
                  )}

                  {savedAddresses.length > 0 && (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[13px] font-semibold text-[#1D1D1F]">
                          Alamat Tersimpan
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedAddressId(null);
                            setAddress('');
                            setCity('');
                            setPostalCode('');
                            setSaveToBook(true);
                          }}
                          className="text-[12px] font-medium text-[#0071E3] hover:underline cursor-pointer"
                        >
                          + Pakai Alamat Baru
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {savedAddresses.map((addr) => {
                          const isSelected = selectedAddressId === addr.id;
                          return (
                            <div
                              key={addr.id}
                              onClick={() => {
                                applySavedAddress(addr);
                                setGpsStatus('idle');
                                setGpsMessage('');
                              }}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  applySavedAddress(addr);
                                }
                              }}
                              className={`p-3.5 rounded-[16px] bg-white text-left transition-all cursor-pointer space-y-1.5 ${
                                isSelected ? 'ring-2 ring-[#0071E3]' : 'hover:bg-[#FAFAFC]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="text-[13px] font-semibold text-[#1D1D1F] truncate">
                                    {addr.label}
                                  </span>
                                  {addr.isPrimary && (
                                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#0071E3]/10 text-[#0071E3] shrink-0">
                                      Utama
                                    </span>
                                  )}
                                </div>
                                <div
                                  className="flex items-center gap-1.5 shrink-0"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  {!addr.isPrimary && (
                                    <button
                                      type="button"
                                      onClick={() => handleSetPrimary(addr.id)}
                                      className="text-[11px] font-medium text-[#0071E3] hover:underline px-1.5 py-1 cursor-pointer"
                                    >
                                      Jadikan Utama
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteAddress(addr.id)}
                                    aria-label={`Hapus alamat ${addr.label}`}
                                    className="p-1.5 rounded-full text-[#6E6E73] hover:text-[#D70015] hover:bg-[#F5F5F7] cursor-pointer"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </div>
                              </div>
                              <p className="text-[12px] font-medium text-[#1D1D1F] truncate">
                                {addr.name} · {addr.phone}
                              </p>
                              <p className="text-[12px] text-[#6E6E73] line-clamp-2">
                                {addr.address}{addr.city ? `, ${addr.city}` : ''}{addr.postalCode ? ` ${addr.postalCode}` : ''}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <form onSubmit={handleNextStep1} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[13px] font-medium text-[#1D1D1F] mb-1.5">
                          Nama Lengkap Penerima
                        </label>
                        <input
                          id="checkout-field-name"
                          type="text"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Contoh: Budi Santoso"
                          className={`w-full min-h-[44px] px-4 rounded-[12px] bg-white text-[14px] text-[#1D1D1F] placeholder:text-[#86868B] focus:outline-none focus:ring-2 focus:ring-[#0071E3] ${
                            errors.name ? 'ring-2 ring-[#D70015]' : ''
                          }`}
                        />
                        {errors.name && <p className="text-[12px] text-[#D70015] mt-1">{errors.name}</p>}
                      </div>

                      <div>
                        <label className="block text-[13px] font-medium text-[#1D1D1F] mb-1.5">
                          Nomor WhatsApp
                        </label>
                        <input
                          id="checkout-field-phone"
                          type="tel"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="081234567890"
                          className={`w-full min-h-[44px] px-4 rounded-[12px] bg-white text-[14px] text-[#1D1D1F] placeholder:text-[#86868B] focus:outline-none focus:ring-2 focus:ring-[#0071E3] ${
                            errors.phone ? 'ring-2 ring-[#D70015]' : ''
                          }`}
                        />
                        {errors.phone && <p className="text-[12px] text-[#D70015] mt-1">{errors.phone}</p>}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                      <div className="sm:col-span-5">
                        <label className="block text-[13px] font-medium text-[#1D1D1F] mb-1.5">
                          Email Konfirmasi
                        </label>
                        <input
                          id="checkout-field-email"
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="budi@email.com"
                          className={`w-full min-h-[44px] px-4 rounded-[12px] bg-white text-[14px] text-[#1D1D1F] placeholder:text-[#86868B] focus:outline-none focus:ring-2 focus:ring-[#0071E3] ${
                            errors.email ? 'ring-2 ring-[#D70015]' : ''
                          }`}
                        />
                        {errors.email && <p className="text-[12px] text-[#D70015] mt-1">{errors.email}</p>}
                      </div>

                      <div className="sm:col-span-5">
                        <label className="block text-[13px] font-medium text-[#1D1D1F] mb-1.5">
                          Kota / Kabupaten
                        </label>
                        <input
                          id="checkout-field-city"
                          type="text"
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          placeholder="Jakarta Selatan"
                          className={`w-full min-h-[44px] px-4 rounded-[12px] bg-white text-[14px] text-[#1D1D1F] placeholder:text-[#86868B] focus:outline-none focus:ring-2 focus:ring-[#0071E3] ${
                            errors.city ? 'ring-2 ring-[#D70015]' : ''
                          }`}
                        />
                        {errors.city && <p className="text-[12px] text-[#D70015] mt-1">{errors.city}</p>}
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[13px] font-medium text-[#1D1D1F] mb-1.5">
                          Kode Pos
                        </label>
                        <input
                          type="text"
                          value={postalCode}
                          onChange={(e) => setPostalCode(e.target.value)}
                          placeholder="12190"
                          maxLength={10}
                          className="w-full min-h-[44px] px-3.5 rounded-[12px] bg-white text-[14px] text-[#1D1D1F] placeholder:text-[#86868B] focus:outline-none focus:ring-2 focus:ring-[#0071E3]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[13px] font-medium text-[#1D1D1F] mb-1.5">
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin size={14} className="text-[#0071E3]" />
                          Wilayah / Provinsi Tujuan
                        </span>
                      </label>
                      <AppleSelect
                        value={zoneId}
                        onChange={setZoneId}
                        options={SHIPPING_ZONES.map((z) => ({ value: z.id, label: z.label }))}
                      />
                    </div>

                    <div>
                      <label className="block text-[13px] font-medium text-[#1D1D1F] mb-1.5">
                        Alamat Lengkap
                      </label>
                      <textarea
                        id="checkout-field-address"
                        rows={2}
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="Jalan, Nomor Rumah, RT/RW, Kelurahan, Kecamatan"
                        className={`w-full min-h-[82px] px-4 py-3 rounded-[12px] bg-white text-[14px] text-[#1D1D1F] placeholder:text-[#86868B] resize-none focus:outline-none focus:ring-2 focus:ring-[#0071E3] ${
                          errors.address ? 'ring-2 ring-[#D70015]' : ''
                        }`}
                      />
                      {errors.address && <p className="text-[12px] text-[#D70015] mt-1">{errors.address}</p>}
                    </div>

                    {/* Save Address to Address Book */}
                    <div className="p-4 rounded-[18px] bg-white space-y-3.5">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-[10px] bg-[#0071E3]/10 text-[#0071E3] flex items-center justify-center shrink-0">
                            <BookmarkPlus size={16} />
                          </div>
                          <div className="min-w-0">
                            <p className="text-[13px] font-medium text-[#1D1D1F]">
                              Simpan ke Daftar Alamat
                            </p>
                            <p className="text-[11px] text-[#6E6E73]">
                              Pakai otomatis untuk pesanan berikutnya
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={saveToBook}
                          aria-label="Simpan alamat ke Daftar Alamat"
                          onClick={() => setSaveToBook((v) => !v)}
                          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-[#0071E3] focus:ring-offset-2 ${
                            saveToBook ? 'bg-[#0071E3]' : 'bg-[#D2D2D7]'
                          }`}
                        >
                          <span
                            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition duration-200 ${
                              saveToBook ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>

                      {saveToBook && (() => {
                        const presets = ['Rumah', 'Kantor', 'Kos'];
                        const isCustomLabel = !presets.includes(addressLabel);
                        return (
                          <div className="pt-3.5 border-t border-black/[0.06] space-y-3.5">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                              <span className="text-[12px] font-medium text-[#6E6E73]">
                                Label Alamat
                              </span>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {presets.map((preset) => (
                                  <button
                                    key={preset}
                                    type="button"
                                    onClick={() => setAddressLabel(preset)}
                                    className={`px-3.5 py-1.5 rounded-[980px] text-[12px] font-medium cursor-pointer transition-colors ${
                                      addressLabel === preset
                                        ? 'bg-[#1D1D1F] text-white'
                                        : 'bg-[#F5F5F7] text-[#1D1D1F] hover:bg-[#E8E8ED]'
                                    }`}
                                  >
                                    {preset}
                                  </button>
                                ))}
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (!isCustomLabel) setAddressLabel('');
                                  }}
                                  className={`px-3.5 py-1.5 rounded-[980px] text-[12px] font-medium cursor-pointer transition-colors ${
                                    isCustomLabel
                                      ? 'bg-[#1D1D1F] text-white'
                                      : 'bg-[#F5F5F7] text-[#1D1D1F] hover:bg-[#E8E8ED]'
                                  }`}
                                >
                                  Lainnya
                                </button>
                              </div>
                            </div>

                            {isCustomLabel && (
                              <input
                                type="text"
                                value={addressLabel}
                                onChange={(e) => setAddressLabel(e.target.value)}
                                placeholder="Ketik label alamat (mis. Studio, Gudang)"
                                maxLength={24}
                                className="w-full min-h-[40px] px-3.5 rounded-[12px] bg-[#F5F5F7] text-[13px] text-[#1D1D1F] placeholder:text-[#86868B] focus:outline-none focus:ring-2 focus:ring-[#0071E3]"
                              />
                            )}

                            <div className="flex items-center justify-between gap-3 pt-2 border-t border-black/[0.06]">
                              <span className="text-[13px] font-medium text-[#1D1D1F]">
                                Jadikan Alamat Utama
                              </span>
                              <button
                                type="button"
                                role="switch"
                                aria-checked={saveAsPrimary}
                                aria-label="Jadikan Alamat Utama"
                                onClick={() => setSaveAsPrimary((v) => !v)}
                                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-[#0071E3] focus:ring-offset-2 ${
                                  saveAsPrimary ? 'bg-[#0071E3]' : 'bg-[#D2D2D7]'
                                }`}
                              >
                                <span
                                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition duration-200 ${
                                    saveAsPrimary ? 'translate-x-5' : 'translate-x-0'
                                  }`}
                                />
                              </button>
                            </div>
                          </div>
                        );
                      })()}
                    </div>

                    {/* Courier Options */}
                    <div className="space-y-3 pt-2">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                        <label className="text-[14px] font-semibold text-[#1D1D1F]">
                          Pilih Ekspedisi
                        </label>
                        <span className="text-[12px] text-[#1D7F3E] font-medium">
                          Gratis ongkir Jabodetabek min. {formatIDR(FREE_SHIPPING_THRESHOLD)}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {shippingOptions.map((c) => {
                          const active = selectedCourierId === c.id;
                          return (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => setSelectedCourierId(c.id)}
                              className={`p-4 rounded-[18px] text-left transition-all flex items-start justify-between gap-3 cursor-pointer ${
                                active
                                  ? 'bg-white ring-2 ring-[#0071E3]'
                                  : 'bg-white hover:bg-[#FAFAFC]'
                              }`}
                            >
                              <div className="space-y-0.5 min-w-0">
                                <p className="text-[14px] font-semibold text-[#1D1D1F] truncate">
                                  {c.name}
                                </p>
                                <p className="text-[12px] text-[#424245]">
                                  {c.eta} · {c.weightKg} kg
                                </p>
                                <p className="text-[12px] text-[#6E6E73] leading-snug">{c.desc}</p>
                              </div>
                              <div className="text-right shrink-0">
                                {c.isFreePromo && (
                                  <span className="block text-[12px] text-[#86868B] line-through tabular-nums">
                                    {formatIDR(c.originalCost)}
                                  </span>
                                )}
                                <span
                                  className={`text-[14px] font-semibold tabular-nums ${
                                    c.cost === 0 ? 'text-[#1D7F3E]' : 'text-[#1D1D1F]'
                                  }`}
                                >
                                  {c.cost > 0 ? formatIDR(c.cost) : 'Gratis'}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="pt-5 flex justify-between items-center gap-3 border-t border-[#D2D2D7]/70">
                      <button
                        type="button"
                        onClick={onBackToCart}
                        className="h-[44px] px-5 rounded-[980px] bg-white hover:bg-[#E8E8ED] text-[#1D1D1F] text-[14px] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <ArrowLeft size={15} />
                        <span>Kembali</span>
                      </button>

                      <button
                        type="submit"
                        className="h-[44px] px-6 rounded-[980px] bg-[#0071E3] hover:bg-[#0077ED] text-white text-[14px] font-normal inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <span>Lanjut ke Pembayaran</span>
                        <ArrowRight size={15} />
                      </button>
                    </div>
                  </form>
                </motion.div>
              )}

              {/* STEP 2 */}
              {currentStep === 2 && (
                <motion.div
                  key="step-2"
                  initial={{ opacity: 0, x: 14 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -14 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-6"
                >
                  <div className="border-b border-[#D2D2D7]/70 pb-4">
                    <h2 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] text-[#1D1D1F]">
                      Pembayaran &amp; Voucher
                    </h2>
                    <p className="text-[13px] text-[#6E6E73] mt-0.5">
                      Pilih QRIS atau transfer bank, masukkan kode promo bila ada, lalu buat pesanan.
                    </p>
                  </div>

                  {/* Payment Notice */}
                  <div className="p-4 rounded-[18px] bg-white flex items-start gap-3 text-[13px] text-[#424245]">
                    <Info size={16} className="text-[#0071E3] shrink-0 mt-0.5" />
                    <p className="leading-relaxed">
                      Transfer sesuai nominal tagihan hingga <strong className="text-[#1D1D1F]">3 digit kode unik</strong>, lalu unggah bukti transfer agar admin segera memverifikasi pesanan.
                    </p>
                  </div>

                  {submitError && (
                    <div
                      id="checkout-submit-error"
                      className="p-4 rounded-[18px] bg-white ring-1 ring-[#FF3B30]/30 text-[#FF3B30] text-[13px] flex items-center gap-2.5"
                    >
                      <AlertCircle size={16} className="shrink-0" />
                      <span>{submitError}</span>
                    </div>
                  )}

                  {/* Voucher Box */}
                  <div className="bg-white p-5 rounded-[20px] space-y-3">
                    <div className="flex items-center gap-2 text-[14px] font-semibold text-[#1D1D1F]">
                      <Tag size={15} className="text-[#0071E3]" />
                      <span>Voucher Diskon</span>
                    </div>

                    {appliedVoucher ? (
                      <div className="p-3.5 bg-[#F5F5F7] rounded-[14px] flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <Check size={16} className="text-[#1D7F3E] shrink-0" />
                          <div>
                            <p className="text-[13px] font-semibold text-[#1D1D1F]">
                              Voucher {appliedVoucher.kode} aktif
                            </p>
                            <p className="text-[12px] text-[#1D7F3E] font-medium">
                              Hemat {formatIDR(discountAmount)}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={handleRemoveVoucher}
                          className="w-10 h-10 rounded-full bg-white hover:bg-[#E8E8ED] text-[#1D1D1F] flex items-center justify-center cursor-pointer"
                          aria-label="Hapus kupon"
                        >
                          <X size={15} />
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="flex items-center gap-2 w-full">
                          <input
                            type="text"
                            placeholder="Masukkan kode voucher"
                            value={promoCodeInput}
                            onChange={(e) => setPromoCodeInput(e.target.value)}
                            autoComplete="off"
                            autoCorrect="off"
                            autoCapitalize="characters"
                            spellCheck={false}
                            enterKeyHint="done"
                            className="flex-1 min-w-0 h-[44px] px-3.5 sm:px-4 rounded-[12px] bg-[#F5F5F7] text-[16px] sm:text-[14px] uppercase placeholder:normal-case text-[#1D1D1F] placeholder:text-[#86868B] focus:outline-none focus:ring-2 focus:ring-[#0071E3]"
                          />
                          <button
                            type="button"
                            onClick={() => handleApplyVoucher()}
                            disabled={validatingVoucher}
                            className="h-[44px] px-4 sm:px-5 rounded-[980px] bg-[#1D1D1F] hover:bg-[#323236] text-white text-[13px] font-medium shrink-0 transition-colors cursor-pointer"
                          >
                            {validatingVoucher ? 'Cek...' : 'Pakai'}
                          </button>
                        </div>
                        {voucherError && <p className="text-[12px] text-[#FF3B30]">{voucherError}</p>}
                      </div>
                    )}
                  </div>

                  {/* Payment Method Selector */}
                  <div className="space-y-3">
                    <span className="text-[14px] font-semibold text-[#1D1D1F] block">
                      Metode Pembayaran
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {[
                        {
                          key: 'bank_transfer',
                          title: 'Transfer BRI',
                          sub: 'a.n. Soul Nurrahman',
                          icon: CreditCard
                        },
                        {
                          key: 'bank_mandiri',
                          title: 'Transfer Mandiri',
                          sub: 'a.n. Soul Nurrahman',
                          icon: CreditCard
                        },
                        {
                          key: 'qris',
                          title: 'QRIS Statis',
                          sub: 'GoPay, OVO, Dana, m-Banking',
                          icon: QrCode
                        }
                      ].map((m) => {
                        const Icon = m.icon;
                        const active = paymentMethod === m.key;
                        return (
                          <button
                            key={m.key}
                            type="button"
                            onClick={() => setPaymentMethod(m.key)}
                            className={`p-4 rounded-[18px] text-left flex items-center justify-between gap-2.5 transition-all cursor-pointer ${
                              active ? 'bg-white ring-2 ring-[#0071E3]' : 'bg-white hover:bg-[#FAFAFC]'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Icon
                                size={18}
                                strokeWidth={1.7}
                                className={active ? 'text-[#0071E3] shrink-0' : 'text-[#6E6E73] shrink-0'}
                              />
                              <div className="min-w-0">
                                <p className="text-[13px] font-semibold text-[#1D1D1F]">{m.title}</p>
                                <p className="text-[12px] text-[#6E6E73] truncate">{m.sub}</p>
                              </div>
                            </div>
                            <span
                              className={`w-4 h-4 rounded-full border shrink-0 ${
                                active ? 'border-[5px] border-[#0071E3]' : 'border-[#D2D2D7]'
                              }`}
                            />
                          </button>
                        );
                      })}
                    </div>

                    {(paymentMethod === 'bank_transfer' || paymentMethod === 'bank_mandiri') && (() => {
                      const bankInfo =
                        paymentMethod === 'bank_transfer'
                          ? {
                              bankName: 'Bank BRI',
                              accountNumber: '044201012908535',
                              accountDisplay: '0442 0101 2908 535',
                              accountHolder: 'Soul Nurrahman'
                            }
                          : {
                              bankName: 'Bank Mandiri',
                              accountNumber: '1290015349349',
                              accountDisplay: '1290015349349',
                              accountHolder: 'Soul Nurrahman'
                            };
                      return (
                        <div className="p-5 rounded-[20px] bg-white space-y-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <p className="text-[12px] text-[#6E6E73]">Transfer ke Rekening</p>
                              <p className="text-[16px] font-semibold text-[#1D1D1F]">{bankInfo.bankName}</p>
                            </div>
                            <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-[#F5F5F7] text-[#6E6E73]">
                              Verifikasi Manual
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="p-3.5 rounded-[14px] bg-[#F5F5F7] flex items-center justify-between gap-3">
                              <div className="min-w-0">
                                <p className="text-[11px] text-[#6E6E73]">Nomor Rekening</p>
                                <p className="text-[15px] font-semibold text-[#1D1D1F] tabular-nums tracking-wide">
                                  {bankInfo.accountDisplay}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleCopyValue('account', bankInfo.accountNumber)}
                                className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[980px] bg-white hover:bg-[#E8E8ED] text-[12px] font-medium text-[#0071E3] cursor-pointer shadow-xs"
                              >
                                {copiedField === 'account' ? (
                                  <>
                                    <Check size={13} className="text-[#1D7F3E]" />
                                    <span className="text-[#1D7F3E]">Tersalin</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy size={13} />
                                    <span>Salin</span>
                                  </>
                                )}
                              </button>
                            </div>

                            <div className="p-3.5 rounded-[14px] bg-[#F5F5F7] flex items-center justify-between gap-3">
                              <div className="min-w-0">
                                <p className="text-[11px] text-[#6E6E73]">Atas Nama</p>
                                <p className="text-[15px] font-semibold text-[#1D1D1F] truncate">
                                  {bankInfo.accountHolder}
                                </p>
                              </div>
                            </div>
                          </div>

                          <div className="p-3.5 rounded-[14px] bg-[#F5F5F7] flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <p className="text-[11px] text-[#6E6E73]">Total Transfer (termasuk kode unik +{uniqueCode})</p>
                              <p className="text-[16px] font-semibold text-[#1D1D1F] tabular-nums">
                                {formatIDR(finalTotal)}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCopyValue('total', finalTotal)}
                              className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[980px] bg-white hover:bg-[#E8E8ED] text-[12px] font-medium text-[#0071E3] cursor-pointer shadow-xs"
                            >
                              {copiedField === 'total' ? (
                                <>
                                  <Check size={13} className="text-[#1D7F3E]" />
                                  <span className="text-[#1D7F3E]">Tersalin</span>
                                </>
                              ) : (
                                <>
                                  <Copy size={13} />
                                  <span>Salin Nominal</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })()}

                    {paymentMethod === 'qris' && (
                      <div className="p-5 rounded-[20px] bg-white flex flex-col sm:flex-row items-center gap-5">
                        <div className="flex flex-col items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setShowQrZoom(true)}
                            title="Ketuk untuk memperbesar QRIS"
                            className="group relative rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#0071E3] cursor-zoom-in"
                          >
                            <img
                              src="/images/qris-blu-static.jpg"
                              alt="QRIS TechCare"
                              className="w-44 h-44 sm:w-48 sm:h-48 object-contain rounded-2xl bg-white p-2 border border-black/5 shadow-sm transition-transform group-hover:scale-[1.01]"
                            />
                            <span className="mt-1.5 block text-[11px] font-medium text-[#6E6E73]">
                              Ketuk QR untuk perbesar
                            </span>
                          </button>
                          <a
                            href="/images/qris-blu-static.jpg"
                            download="QRIS-TechCare-Blu.jpg"
                            className="text-[12px] font-medium text-[#0071E3] hover:underline"
                          >
                            Unduh Gambar QRIS
                          </a>
                        </div>
                        <div className="text-[13px] text-[#6E6E73] space-y-1.5 text-center sm:text-left min-w-0">
                          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                            <p className="font-semibold text-[#1D1D1F]">QRIS Nasional TechCare</p>
                            <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#F5F5F7] text-[#6E6E73]">
                              QR Statis · Unggah Bukti
                            </span>
                          </div>
                          <p>
                            Scan QRIS sebesar{' '}
                            <strong className="text-[#1D1D1F] tabular-nums">{formatIDR(finalTotal)}</strong>{' '}
                            (termasuk kode unik <strong className="text-[#1D1D1F]">+{uniqueCode}</strong>).
                          </p>
                          <p className="text-[12px] text-[#6E6E73]">
                            Scan QRIS di atas, bayar sesuai nominal, lalu unggah bukti transfer pada halaman pesanan.
                          </p>
                          <p className="text-[12px] inline-flex items-center gap-1">
                            <Clock size={12} /> Batas pembayaran 24 jam.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Optional Instant Proof Upload */}
                  <div className="p-5 rounded-[20px] bg-white space-y-3">
                    <div className="flex items-center gap-2 text-[13px] font-semibold text-[#1D1D1F]">
                      <Upload size={15} className="text-[#0071E3]" />
                      <span>Unggah Bukti Bayar Sekarang (Opsional)</span>
                    </div>
                    <p className="text-[12px] text-[#6E6E73]">
                      Anda juga bisa mengunggah bukti transfer nanti dari halaman Detail Pesanan.
                    </p>
                    <label className="inline-flex items-center gap-2 h-[40px] px-4 rounded-[980px] bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[#1D1D1F] text-[13px] font-medium cursor-pointer transition-colors">
                      <Upload size={14} className="text-[#0071E3]" />
                      <span>{proofPreview ? 'Ganti Gambar Bukti' : 'Pilih Gambar Bukti'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleProofFile}
                        className="hidden"
                      />
                    </label>
                    {proofPreview && (
                      <div className="flex items-center gap-3 pt-1">
                        <img
                          src={proofPreview}
                          alt="Preview bukti"
                          className="h-14 w-14 rounded-xl object-cover bg-[#F5F5F7]"
                        />
                        <input
                          type="text"
                          value={paymentNotes}
                          onChange={(e) => setPaymentNotes(e.target.value)}
                          placeholder="Catatan transfer (mis. BRI a.n. Budi)"
                          className="flex-1 min-h-[44px] px-4 rounded-[12px] bg-[#F5F5F7] text-[14px] text-[#1D1D1F] focus:outline-none focus:ring-2 focus:ring-[#0071E3]"
                        />
                      </div>
                    )}
                  </div>

                  <div className="pt-4 flex justify-between items-center gap-3 border-t border-[#D2D2D7]/70">
                    <button
                      type="button"
                      onClick={() => setCurrentStep(1)}
                      className="h-[44px] px-5 rounded-[980px] bg-white hover:bg-[#E8E8ED] text-[#1D1D1F] text-[14px] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <ArrowLeft size={15} />
                      <span>Kembali</span>
                    </button>

                    <button
                      type="button"
                      disabled={actionStatus !== 'idle'}
                      onClick={handleFinishOrder}
                      className="h-[44px] px-6 rounded-[980px] bg-[#0071E3] hover:bg-[#0077ED] disabled:opacity-50 text-white text-[14px] font-normal inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      {actionStatus === 'processing' ? (
                        <span>Membuat Invoice...</span>
                      ) : actionStatus === 'success' ? (
                        <span>Pesanan Dibuat</span>
                      ) : (
                        <>
                          <span>Buat Pesanan</span>
                          <ArrowRight size={15} />
                        </>
                      )}
                    </button>
                  </div>
                </motion.div>
              )}

              {/* STEP 3: SUCCESS INVOICE */}
              {currentStep === 3 && completedOrder && (
                <motion.div
                  key="step-3"
                  initial={{ opacity: 0, scale: 0.97 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.25 }}
                  className="text-center py-6 space-y-6"
                >
                  <div className="w-16 h-16 rounded-full bg-white text-[#1D7F3E] flex items-center justify-center mx-auto">
                    <CheckCircle2 size={32} strokeWidth={1.7} />
                  </div>

                  <div className="space-y-1.5">
                    <h2 className="text-[24px] sm:text-[30px] font-semibold tracking-[-0.025em] text-[#1D1D1F]">
                      Pesanan berhasil dibuat.
                    </h2>
                    <p className="text-[14px] text-[#6E6E73] max-w-md mx-auto leading-relaxed">
                      Lanjutkan ke halaman Instruksi Pembayaran untuk melihat rekening/QRIS, batas waktu 24 jam, dan unggah bukti transfer.
                    </p>
                  </div>

                  <div className="bg-white p-6 rounded-[22px] max-w-md mx-auto text-left space-y-2.5 text-[13px]">
                    <div className="flex justify-between items-center border-b border-[#D2D2D7]/70 pb-3">
                      <span className="text-[#6E6E73]">Nomor Invoice</span>
                      <span className="font-semibold text-[#1D1D1F] text-[15px]">
                        #{completedOrder.nomorPesanan}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-[#6E6E73]">Penerima</span>
                      <span className="font-medium text-[#1D1D1F]">{completedOrder.customer.nama}</span>
                    </div>
                    <div className="flex justify-between items-center gap-2">
                      <span className="text-[#6E6E73]">Ekspedisi</span>
                      <span className="text-[#1D1D1F] text-right max-w-[64%]">{completedOrder.kurir}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-[#6E6E73]">Metode Bayar</span>
                      <span className="text-[#1D1D1F]">{completedOrder.metodeBayar}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-[#6E6E73]">Kode Unik</span>
                      <span className="font-semibold text-[#1D1D1F] tabular-nums">
                        +{formatIDR(completedOrder.uniqueCode || 0)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center pt-3 border-t border-[#D2D2D7]/70 text-[15px] font-semibold">
                      <span>Total Transfer Tepat</span>
                      <span className="text-[17px] text-[#1D1D1F] tabular-nums">
                        {formatIDR(completedOrder.total)}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOrderCompleted(completedOrder.nomorPesanan)}
                    className="h-[46px] px-7 rounded-[980px] bg-[#0071E3] hover:bg-[#0077ED] text-white text-[15px] font-normal inline-flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <span>Lihat Instruksi Bayar &amp; Lacak</span>
                    <ArrowRight size={16} />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Right Sticky Order Summary Card (visible on Steps 1 & 2) */}
          {currentStep < 3 && (
            <aside className="lg:col-span-4 lg:sticky lg:top-20 bg-[#F5F5F7] rounded-[24px] p-6 space-y-5">
              <div className="flex items-center justify-between border-b border-[#D2D2D7]/70 pb-3.5">
                <h3 className="text-[17px] font-semibold tracking-[-0.015em] text-[#1D1D1F]">
                  Ringkasan
                </h3>
                <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#6E6E73] tabular-nums">
                  <Package size={13} /> {formatWeight(totalWeightGram)} ({billableKg} kg)
                </span>
              </div>

              <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
                {items.map((it) => (
                  <div key={it.variantKey || it.id} className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-white p-1.5 flex items-center justify-center shrink-0">
                      <img src={it.gambar} alt={it.nama} className="max-h-full max-w-full object-contain" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-semibold text-[#1D1D1F] truncate">{it.nama}</p>
                      <p className="text-[12px] text-[#6E6E73] truncate">
                        {it.jumlah}× · {it.specLabel || it.warna}
                      </p>
                    </div>
                    <span className="text-[13px] font-semibold text-[#1D1D1F] shrink-0 tabular-nums">
                      {formatIDR(it.harga * it.jumlah)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="pt-4 border-t border-[#D2D2D7]/70 space-y-2 text-[13px]">
                <div className="flex justify-between text-[#6E6E73]">
                  <span>Subtotal</span>
                  <span className="tabular-nums font-medium text-[#1D1D1F]">{formatIDR(subtotal)}</span>
                </div>
                {discountAmount > 0 && (
                  <div className="flex justify-between text-[#D70015] font-medium">
                    <span>Diskon ({appliedVoucher?.kode})</span>
                    <span className="tabular-nums">-{formatIDR(discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-[#6E6E73] gap-2">
                  <span className="truncate">Ongkir ({selectedCourier.name})</span>
                  <span className="font-medium text-[#1D1D1F] shrink-0 tabular-nums">
                    {selectedCourier.cost > 0 ? formatIDR(selectedCourier.cost) : 'Gratis'}
                  </span>
                </div>
                <div className="flex justify-between text-[#6E6E73]">
                  <span>Kode Unik</span>
                  <span className="font-medium text-[#1D1D1F] tabular-nums">+{formatIDR(uniqueCode)}</span>
                </div>

                <div className="flex justify-between items-baseline pt-3.5 border-t border-[#D2D2D7]">
                  <span className="text-[15px] font-semibold text-[#1D1D1F]">Total</span>
                  <span className="text-[19px] font-semibold text-[#1D1D1F] tabular-nums">
                    {formatIDR(finalTotal)}
                  </span>
                </div>
              </div>

              <div className="p-3.5 rounded-[16px] bg-white flex items-center gap-2.5 text-[12px] text-[#6E6E73]">
                <ShieldCheck size={16} className="text-[#1D7F3E] shrink-0" />
                <span>Stok diamankan otomatis · Garansi toko 30–90 hari.</span>
              </div>
            </aside>
          )}
        </div>
      </div>

      {showGpsPrompt && (
        <div
          className="fixed inset-0 z-50 bg-black/35 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Izinkan akses lokasi GPS"
          onClick={() => {
            try { sessionStorage.setItem('techcare_gps_prompted', '1'); } catch {}
            setShowGpsPrompt(false);
          }}
        >
          <div
            className="bg-white rounded-t-[24px] sm:rounded-[24px] p-6 max-w-md w-full shadow-2xl space-y-5 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-full bg-[#0071E3]/10 text-[#0071E3] flex items-center justify-center mx-auto">
              <Navigation size={22} />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-[19px] font-semibold tracking-[-0.02em] text-[#1D1D1F]">
                Isi Alamat Otomatis via GPS?
              </h3>
              <p className="text-[13px] text-[#6E6E73] leading-relaxed">
                Izinkan lokasi agar alamat, kota, kode pos, dan estimasi ongkir terisi otomatis tanpa mengetik ulang.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  try { sessionStorage.setItem('techcare_gps_prompted', '1'); } catch {}
                  setShowGpsPrompt(false);
                  handleDetectGps();
                }}
                className="w-full sm:flex-1 min-h-[44px] px-5 rounded-[980px] bg-[#0071E3] hover:bg-[#0077ED] text-white text-[14px] font-medium transition-colors cursor-pointer"
              >
                Izinkan Lokasi
              </button>
              <button
                type="button"
                onClick={() => {
                  try { sessionStorage.setItem('techcare_gps_prompted', '1'); } catch {}
                  setShowGpsPrompt(false);
                }}
                className="w-full sm:flex-1 min-h-[44px] px-5 rounded-[980px] bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[#1D1D1F] text-[14px] font-medium transition-colors cursor-pointer"
              >
                Isi Manual
              </button>
            </div>
          </div>
        </div>
      )}

      {showQrZoom && (
        <div
          className="fixed inset-0 z-50 bg-black/35 backdrop-blur-md flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Perbesar QRIS TechCare"
          onClick={() => setShowQrZoom(false)}
        >
          <div
            className="bg-white rounded-[24px] p-5 sm:p-6 max-w-md w-full shadow-2xl space-y-4 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[16px] font-semibold text-[#1D1D1F]">QRIS Nasional TechCare</h3>
              <button
                type="button"
                onClick={() => setShowQrZoom(false)}
                aria-label="Tutup perbesaran QR"
                className="w-9 h-9 rounded-full bg-[#F5F5F7] hover:bg-[#E8E8ED] flex items-center justify-center text-[#1D1D1F] cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <img
              src="/images/qris-blu-static.jpg"
              alt="QRIS TechCare ukuran penuh"
              className="w-full max-h-[70dvh] object-contain rounded-2xl bg-white border border-black/5"
            />
            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-[13px] font-medium text-[#1D1D1F] tabular-nums">
                Nominal: {formatIDR(finalTotal)}
              </span>
              <a
                href="/images/qris-blu-static.jpg"
                download="QRIS-TechCare-Blu.jpg"
                className="px-4 py-2 rounded-[980px] bg-[#0071E3] hover:bg-[#0077ED] text-white text-[13px] font-medium"
              >
                Unduh QRIS
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
