import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { X, Lock, Mail, User, Phone, AlertCircle, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { triggerHaptic } from '../utils/haptics';

function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

const PHONE_OTP_ENABLED = import.meta.env?.VITE_ENABLE_PHONE_OTP === 'true';

export default function AuthModal() {
  const {
    isAuthModalOpen,
    closeAuthModal,
    authModalTab,
    setAuthModalTab,
    authNotice,
    login,
    register,
    loginWithGoogle,
    sendPhoneOtp,
    verifyPhoneOtp,
    sendEmailOtp,
    verifyEmailOtp
  } = useAuth();

  const [loginMethod, setLoginMethod] = useState('password'); // 'password' | 'phone' | 'email_otp'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');

  // OTP state
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpConfirmObj, setOtpConfirmObj] = useState(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const otpRefs = useRef([]);
  const [infoMessage, setInfoMessage] = useState('');

  const [error, setError] = useState('');
  const [shakeKey, setShakeKey] = useState(0);
  const [loading, setLoading] = useState(false);

  const triggerErrorFeedback = () => {
    setShakeKey((k) => k + 1);
    triggerHaptic('error');
  };

  useEffect(() => {
    if (!isAuthModalOpen) {
      setLoginMethod('password');
      setEmail('');
      setPassword('');
      setShowPassword(false);
      setRememberMe(false);
      setOtpCode('');
      setOtpSent(false);
      setOtpConfirmObj(null);
      setResendCooldown(0);
      setInfoMessage('');
      setError('');
    }
  }, [isAuthModalOpen]);

  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const t = setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  if (!isAuthModalOpen) return null;

  const resetOtpFlow = () => {
    setOtpCode('');
    setOtpSent(false);
    setOtpConfirmObj(null);
    setInfoMessage('');
    setError('');
  };

  const handleGoogleLogin = async () => {
    setError('');
    setInfoMessage('');
    setLoading(true);
    try {
      await loginWithGoogle();
    } catch (err) {
      const msg = String(err?.message || '');
      if (msg.includes('popup-closed-by-user')) {
        setError('Login Google dibatalkan.');
      } else {
        setError(msg || 'Gagal masuk dengan Google.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');
    setLoading(true);
    try {
      if (loginMethod === 'phone') {
        const confirmation = await sendPhoneOtp(phone, 'tc-recaptcha-container');
        setOtpConfirmObj(confirmation);
        setOtpSent(true);
        setResendCooldown(45);
        setInfoMessage('Kode OTP 6 digit telah dikirim via SMS ke nomor Anda.');
      } else if (loginMethod === 'email_otp') {
        const res = await sendEmailOtp(email);
        setOtpSent(true);
        setResendCooldown(45);
        setInfoMessage(res.message || `Kode OTP 6 digit telah dikirim ke ${email}.`);
      }
    } catch (err) {
      const msg = String(err?.message || '');
      const code = String(err?.code || '');
      if (code.includes('billing-not-enabled') || msg.includes('billing-not-enabled')) {
        setError('Pengiriman SMS OTP ke nomor asli membutuhkan paket Firebase Blaze. Gunakan nomor uji 081234567890 (kode 123456) atau masuk via Google / Email OTP.');
      } else if (code.includes('operation-not-allowed') || msg.includes('SMS unable to be sent')) {
        setError('Pengiriman SMS OTP ke wilayah ini belum diaktifkan di Firebase Console (SMS region policy).');
      } else if (code.includes('too-many-requests')) {
        setError('Terlalu banyak percobaan OTP. Silakan tunggu beberapa saat lalu coba lagi.');
      } else if (code.includes('invalid-phone-number')) {
        setError('Format nomor HP tidak valid. Gunakan nomor Indonesia, misal 081234567890.');
      } else {
        setError(msg || 'Gagal mengirim kode OTP.');
      }
      triggerErrorFeedback();
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e, codeOverride) => {
    if (e && e.preventDefault) e.preventDefault();
    const finalCode = String(codeOverride ?? otpCode).replace(/\D/g, '').slice(0, 6);
    if (finalCode.length !== 6 || loading) return;
    setError('');
    setLoading(true);
    try {
      if (loginMethod === 'phone') {
        await verifyPhoneOtp(otpConfirmObj, finalCode);
      } else if (loginMethod === 'email_otp') {
        await verifyEmailOtp(email, finalCode);
      }
    } catch (err) {
      setError(err?.message || 'Kode OTP salah atau sudah kedaluwarsa.');
      triggerErrorFeedback();
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (authModalTab === 'login') {
        await login(email, password, rememberMe);
      } else {
        await register({ name, email, password, phone });
      }
    } catch (err) {
      setError(err.message || 'Terjadi kesalahan saat memproses akun.');
      triggerErrorFeedback();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0 bg-black/35 backdrop-blur-md"
        onClick={closeAuthModal}
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 12 }}
        transition={{ duration: 0.22, ease: [0.25, 0.1, 0.25, 1] }}
        className="relative bg-white rounded-[28px] max-w-md w-full max-h-[92vh] overflow-y-auto shadow-[0_24px_60px_rgba(0,0,0,0.18)] z-10"
      >
        <div className="px-6 pt-6 pb-2 flex items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#6E6E73]">
              <img
                src="/logo-mark.png"
                alt=""
                aria-hidden="true"
                width={15}
                height={15}
                className="w-[15px] h-[15px] object-contain opacity-90"
              />
              <span>TechCare ID</span>
            </div>
            <h2 className="text-[24px] font-semibold tracking-[-0.025em] text-[#1D1D1F] leading-[1.15]">
              {authModalTab === 'login'
                ? /pesanan/i.test(authNotice || '')
                  ? 'Masuk untuk melihat pesanan.'
                  : /checkout/i.test(authNotice || '')
                  ? 'Masuk untuk checkout lebih cepat.'
                  : 'Masuk ke TechCare.'
                : 'Buat TechCare ID.'}
            </h2>
          </div>
          <button
            type="button"
            onClick={closeAuthModal}
            className="w-11 h-11 -mr-2 -mt-1 rounded-full bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[#1D1D1F] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            aria-label="Tutup"
          >
            <X size={17} />
          </button>
        </div>

        <div className="p-6 pt-4 space-y-4">
          {authNotice && (
            <div className="p-3.5 bg-[#F5F5F7] rounded-[14px] text-[13px] text-[#424245] leading-relaxed">
              {authNotice}
            </div>
          )}

          {/* Segmented Tab Switcher */}
          <div className="grid grid-cols-2 p-1 bg-[#F5F5F7] rounded-[980px]">
            <button
              type="button"
              onClick={() => {
                setAuthModalTab('login');
                resetOtpFlow();
              }}
              className={`min-h-[40px] rounded-[980px] text-[14px] font-medium transition-all cursor-pointer ${
                authModalTab === 'login'
                  ? 'bg-white text-[#1D1D1F] shadow-[0_1px_4px_rgba(0,0,0,0.08)]'
                  : 'text-[#6E6E73] hover:text-[#1D1D1F]'
              }`}
            >
              Masuk
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthModalTab('register');
                resetOtpFlow();
              }}
              className={`min-h-[40px] rounded-[980px] text-[14px] font-medium transition-all cursor-pointer ${
                authModalTab === 'register'
                  ? 'bg-white text-[#1D1D1F] shadow-[0_1px_4px_rgba(0,0,0,0.08)]'
                  : 'text-[#6E6E73] hover:text-[#1D1D1F]'
              }`}
            >
              Daftar Akun
            </button>
          </div>

          {/* Google Sign-In */}
          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={loading}
            className="w-full min-h-[44px] px-4 rounded-[980px] bg-white hover:bg-[#FAFAFC] text-[#1D1D1F] text-[14px] font-medium ring-1 ring-[#D2D2D7] flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            <GoogleLogo />
            <span>Lanjutkan dengan Google</span>
          </button>

          <div className="flex items-center gap-3 text-[11px] uppercase tracking-wider text-[#86868B]">
            <span className="h-px flex-1 bg-[#E5E5EA]" />
            <span>atau</span>
            <span className="h-px flex-1 bg-[#E5E5EA]" />
          </div>

          {/* Sub-mode switcher for Login */}
          {authModalTab === 'login' && (
            <div
              className={`grid ${PHONE_OTP_ENABLED ? 'grid-cols-3' : 'grid-cols-2'} gap-1 p-1 bg-[#F5F5F7] rounded-[14px]`}
            >
              {[
                { key: 'password', label: 'Password' },
                ...(PHONE_OTP_ENABLED ? [{ key: 'phone', label: 'No. HP' }] : []),
                { key: 'email_otp', label: 'Email OTP' }
              ].map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => {
                    setLoginMethod(m.key);
                    resetOtpFlow();
                  }}
                  className={`min-h-[34px] rounded-[10px] text-[12px] font-medium transition-all cursor-pointer ${
                    loginMethod === m.key
                      ? 'bg-white text-[#1D1D1F] shadow-xs'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          )}

          {error && (
            <motion.div
              key={`err-${shakeKey}`}
              initial={{ x: 0 }}
              animate={{ x: [0, -7, 7, -5, 5, 0] }}
              transition={{ duration: 0.35 }}
              className="p-3.5 bg-[#D70015]/10 text-[#D70015] rounded-[14px] text-[13px] flex items-start gap-2"
            >
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </motion.div>
          )}

          {infoMessage && (
            <div className="p-3.5 bg-[#1D7F3E]/10 text-[#1D7F3E] rounded-[14px] text-[13px] leading-relaxed">
              {infoMessage}
            </div>
          )}

          {/* OTP Flows (Phone SMS or Email OTP) */}
          {authModalTab === 'login' && (loginMethod === 'phone' || loginMethod === 'email_otp') ? (
            !otpSent ? (
              <form onSubmit={handleSendOtp} noValidate className="space-y-4">
                {loginMethod === 'phone' ? (
                  <div>
                    <label className="block text-[13px] font-medium text-[#1D1D1F] mb-1.5">
                      Nomor WhatsApp / HP
                    </label>
                    <div className="relative">
                      <Phone size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#86868B]" />
                      <input
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="081234567890"
                        className="w-full min-h-[44px] pl-10 pr-4 rounded-[12px] bg-[#F5F5F7] text-[15px] text-[#1D1D1F] placeholder:text-[#86868B] focus:outline-none focus:ring-2 focus:ring-[#0071E3]"
                      />
                    </div>
                    <p className="text-[11px] text-[#86868B] mt-1.5">
                      Kode OTP 6 digit akan dikirim lewat SMS ke nomor Anda.
                    </p>
                  </div>
                ) : (
                  <div>
                    <label className="block text-[13px] font-medium text-[#1D1D1F] mb-1.5">
                      Alamat Email
                    </label>
                    <div className="relative">
                      <Mail size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#86868B]" />
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="nama@email.com"
                        className="w-full min-h-[44px] pl-10 pr-4 rounded-[12px] bg-[#F5F5F7] text-[15px] text-[#1D1D1F] placeholder:text-[#86868B] focus:outline-none focus:ring-2 focus:ring-[#0071E3]"
                      />
                    </div>
                    <p className="text-[11px] text-[#86868B] mt-1.5">
                      Masuk tanpa password menggunakan kode OTP 6 digit di email.
                    </p>
                  </div>
                )}

                <div id="tc-recaptcha-container" />

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-[46px] rounded-[980px] bg-[#0071E3] hover:bg-[#0077ED] disabled:opacity-50 text-white text-[15px] font-normal transition-colors cursor-pointer"
                >
                  {loading ? 'Mengirim kode...' : 'Kirim Kode OTP'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} noValidate className="space-y-4">
                <div>
                  <label className="block text-[13px] font-medium text-[#1D1D1F] mb-2 text-center">
                    Masukkan 6 Digit Kode Verifikasi
                  </label>
                  <div className="grid grid-cols-6 gap-2 max-w-[310px] mx-auto">
                    {Array.from({ length: 6 }).map((_, idx) => {
                      const digit = otpCode[idx] || '';
                      return (
                        <input
                          key={idx}
                          ref={(el) => {
                            otpRefs.current[idx] = el;
                          }}
                          type="text"
                          inputMode="numeric"
                          autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                          maxLength={6}
                          value={digit}
                          aria-label={`Digit OTP ${idx + 1}`}
                          onChange={(e) => {
                            const raw = e.target.value.replace(/\D/g, '');
                            if (!raw) {
                              const arr = otpCode.split('');
                              arr[idx] = '';
                              setOtpCode(arr.join(''));
                              return;
                            }
                            // Support full paste or iOS/Android one-time-code autofill
                            if (raw.length > 1) {
                              const nextCode = raw.slice(0, 6);
                              setOtpCode(nextCode);
                              const focusIdx = Math.min(nextCode.length, 5);
                              otpRefs.current[focusIdx]?.focus();
                              if (nextCode.length === 6) {
                                handleVerifyOtp(null, nextCode);
                              }
                              return;
                            }
                            const arr = Array.from({ length: 6 }, (_, i) => otpCode[i] || '');
                            arr[idx] = raw;
                            const nextCode = arr.join('').slice(0, 6);
                            setOtpCode(nextCode);
                            if (idx < 5) {
                              otpRefs.current[idx + 1]?.focus();
                            }
                            if (nextCode.length === 6 && !nextCode.includes('undefined')) {
                              handleVerifyOtp(null, nextCode);
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Backspace' && !digit && idx > 0) {
                              otpRefs.current[idx - 1]?.focus();
                            }
                          }}
                          onPaste={(e) => {
                            const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
                            if (pasted) {
                              e.preventDefault();
                              setOtpCode(pasted);
                              otpRefs.current[Math.min(pasted.length, 5)]?.focus();
                              if (pasted.length === 6) {
                                handleVerifyOtp(null, pasted);
                              }
                            }
                          }}
                          className={`h-12 w-full rounded-[12px] text-center text-[20px] font-semibold tabular-nums transition-all focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#0071E3] ${
                            error
                              ? 'bg-[#D70015]/5 text-[#D70015] ring-1 ring-[#D70015]/50'
                              : digit
                              ? 'bg-white text-[#1D1D1F] ring-1 ring-[#D2D2D7]'
                              : 'bg-[#F5F5F7] text-[#1D1D1F]'
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading || otpCode.length !== 6}
                  className="w-full h-[46px] rounded-[980px] bg-[#0071E3] hover:bg-[#0077ED] disabled:opacity-50 text-white text-[15px] font-normal transition-colors cursor-pointer"
                >
                  {loading ? 'Memverifikasi...' : 'Verifikasi & Masuk'}
                </button>

                <div className="flex items-center justify-between text-[12px] pt-1">
                  <button
                    type="button"
                    onClick={resetOtpFlow}
                    className="text-[#6E6E73] hover:text-[#1D1D1F] cursor-pointer"
                  >
                    {loginMethod === 'phone' ? 'Ganti nomor HP' : 'Ganti email'}
                  </button>
                  <button
                    type="button"
                    disabled={resendCooldown > 0 || loading}
                    onClick={handleSendOtp}
                    className="text-[#0071E3] hover:underline disabled:text-[#86868B] disabled:no-underline cursor-pointer"
                  >
                    {resendCooldown > 0 ? `Kirim ulang (${resendCooldown}d)` : 'Kirim ulang kode'}
                  </button>
                </div>
              </form>
            )
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {authModalTab === 'register' && (
                <div>
                  <label className="block text-[13px] font-medium text-[#1D1D1F] mb-1.5">
                    Nama Lengkap
                  </label>
                  <div className="relative">
                    <User size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#86868B]" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Contoh: Budi Pratama"
                      className="w-full min-h-[44px] pl-10 pr-4 rounded-[12px] bg-[#F5F5F7] text-[15px] text-[#1D1D1F] placeholder:text-[#86868B] focus:outline-none focus:ring-2 focus:ring-[#0071E3]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[13px] font-medium text-[#1D1D1F] mb-1.5">
                  Alamat Email
                </label>
                <div className="relative">
                  <Mail size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#86868B]" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@email.com"
                    className="w-full min-h-[44px] pl-10 pr-4 rounded-[12px] bg-[#F5F5F7] text-[15px] text-[#1D1D1F] placeholder:text-[#86868B] focus:outline-none focus:ring-2 focus:ring-[#0071E3]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[13px] font-medium text-[#1D1D1F] mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#86868B]" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={authModalTab === 'register' ? 8 : 6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={authModalTab === 'register' ? 'Min. 8 karakter (huruf & angka)' : 'Masukkan password'}
                    className="w-full min-h-[44px] pl-10 pr-11 rounded-[12px] bg-[#F5F5F7] text-[15px] text-[#1D1D1F] placeholder:text-[#86868B] focus:outline-none focus:ring-2 focus:ring-[#0071E3]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full flex items-center justify-center text-[#86868B] hover:text-[#1D1D1F] transition-colors cursor-pointer"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {authModalTab === 'register' && (
                <div>
                  <label className="block text-[13px] font-medium text-[#1D1D1F] mb-1.5">
                    Nomor WhatsApp (Opsional)
                  </label>
                  <div className="relative">
                    <Phone size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#86868B]" />
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="081234567890"
                      className="w-full min-h-[44px] pl-10 pr-4 rounded-[12px] bg-[#F5F5F7] text-[15px] text-[#1D1D1F] placeholder:text-[#86868B] focus:outline-none focus:ring-2 focus:ring-[#0071E3]"
                    />
                  </div>
                </div>
              )}

              {authModalTab === 'login' && (
                <label className="flex items-center gap-2.5 pt-0.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 rounded border-[#D2D2D7] text-[#0071E3] focus:ring-[#0071E3] accent-[#0071E3] cursor-pointer"
                  />
                  <span className="text-[13px] text-[#424245]">Biarkan saya tetap masuk</span>
                </label>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full h-[46px] rounded-[980px] bg-[#0071E3] hover:bg-[#0077ED] disabled:opacity-50 text-white text-[15px] font-normal transition-colors cursor-pointer mt-2"
              >
                {loading
                  ? 'Memproses...'
                  : authModalTab === 'login'
                  ? 'Masuk'
                  : 'Buat Akun'}
              </button>
            </form>
          )}
        </div>
      </motion.div>
    </div>
  );
}
