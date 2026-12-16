import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { triggerHaptic } from '../utils/haptics.js';
import {
  CheckCircle2,
  Copy,
  Check,
  Upload,
  AlertCircle,
  ChevronLeft,
  XCircle,
  Lock,
  Printer,
  Download,
  ZoomIn,
  X,
  ShieldCheck,
  Truck
} from 'lucide-react';
import AppleSelect from '../components/AppleSelect';
import {
  getOrderByNumber,
  uploadOrderPaymentProof,
  confirmOrderReceived,
  cancelOrder,
  verifyOrderPayment,
  updateOrderStatus,
  getAuthHeaders
} from '../services/api';
import { hasPaymentProof, getWarrantyDeadline } from '../utils/format.js';
import { useAuth } from '../context/AuthContext';
import { formatIDR, formatDate, formatWeight, getRemainingTime } from '../utils/format';

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function maskName(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Pelanggan TechCare';
  return parts.map((p, i) => (i === 0 ? p : `${p[0]}***`)).join(' ');
}

function maskPhone(phone = '') {
  const digits = String(phone).replace(/\D/g, '');
  if (digits.length < 6) return '••••••';
  return `${digits.slice(0, 4)}••••${digits.slice(-3)}`;
}

function maskEmail(email = '') {
  const [userPart, domain] = String(email).split('@');
  if (!userPart || !domain) return '•••@•••';
  return `${userPart.slice(0, 2)}***@${domain}`;
}

function getStatusColorClass(statusKey) {
  switch (statusKey) {
    case 'completed':
      return 'text-[#1D7F3E]';
    case 'shipped':
    case 'processing':
    case 'paid':
      return 'text-[#0071E3]';
    case 'cancelled':
      return 'text-[#D70015]';
    default:
      return 'text-[#B64400]';
  }
}

export default function OrderDetailPage({ orderNumber, onBackToOrders, onBackToShop, backLabel = 'Pesanan' }) {
  const { user, isAdmin, isBuyer, openAuthModal } = useAuth();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [proofPreview, setProofPreview] = useState(null);
  const [notes, setNotes] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [actionMsg, setActionMsg] = useState('');
  const [copiedField, setCopiedField] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [zoomProofUrl, setZoomProofUrl] = useState('');
  const [resolvedProofUrl, setResolvedProofUrl] = useState('');
  const [countdown, setCountdown] = useState(null);
  const [replacingProof, setReplacingProof] = useState(false);
  const [showReviewBox, setShowReviewBox] = useState(false);
  const [reviewText, setReviewText] = useState('');
  const [reviewSaved, setReviewSaved] = useState(false);
  const [adminBusy, setAdminBusy] = useState(false);
  const [adminStatus, setAdminStatus] = useState('');
  const [adminResi, setAdminResi] = useState('');

  const loadOrder = async () => {
    setLoading(true);
    setError('');
    const res = await getOrderByNumber(orderNumber);
    if (res.success) {
      setOrder(res.data);
      setAdminStatus(res.data?.statusKey || 'pending');
      setAdminResi(res.data?.resi || '');
      setReplacingProof(false);
      setProofPreview('');
      setNotes('');
    } else {
      setError(res.error || 'Pesanan tidak ditemukan.');
    }
    setLoading(false);
  };

  useEffect(() => {
    if (orderNumber) loadOrder();
  }, [orderNumber]);

  useEffect(() => {
    const rawUrl = order?.paymentProofUrl || '';
    if (!rawUrl) {
      setResolvedProofUrl('');
      return undefined;
    }
    if (!rawUrl.startsWith('/api/')) {
      setResolvedProofUrl(rawUrl);
      return undefined;
    }
    let active = true;
    let objUrl = '';
    fetch(rawUrl, { headers: getAuthHeaders() })
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (!active || !blob) return;
        objUrl = URL.createObjectURL(blob);
        setResolvedProofUrl(objUrl);
      })
      .catch(() => {
        if (active) setResolvedProofUrl('');
      });
    return () => {
      active = false;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [order?.paymentProofUrl]);

  const proofExists = hasPaymentProof(order);

  useEffect(() => {
    if (
      !order?.paymentDeadline ||
      order.paymentStatus === 'paid' ||
      order.statusKey === 'cancelled' ||
      proofExists
    ) {
      setCountdown(null);
      return;
    }
    let autoCancelled = false;
    const updateTimer = async () => {
      const next = getRemainingTime(order.paymentDeadline);
      setCountdown(next);
      if (next?.expired && order.statusKey === 'pending' && !order.paymentProofUrl && !autoCancelled) {
        autoCancelled = true;
        try {
          const res = await cancelOrder(order.nomorPesanan, 'Batas waktu pembayaran 24 jam telah habis.');
          if (res?.success && res.data) setOrder(res.data);
        } catch {
          // ignore if already cancelled
        }
      }
    };
    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [order?.paymentDeadline, order?.paymentStatus, order?.statusKey, proofExists, order?.nomorPesanan]);

  const buildInvoiceHtml = () => {
    const esc = (v = '') =>
      String(v)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    const isPaid = ['paid', 'processing', 'shipped', 'completed'].includes(order.statusKey);
    const stampText = isPaid
      ? 'LUNAS'
      : order.statusKey === 'awaiting_verification'
      ? 'MENUNGGU VERIFIKASI'
      : order.statusKey === 'cancelled'
      ? 'DIBATALKAN'
      : 'MENUNGGU BAYAR';
    const stampColor = isPaid ? '#1D7F3E' : order.statusKey === 'cancelled' ? '#D70015' : '#B64400';

    const rowsHtml = (order.items || [])
      .map(
        (it) => `
        <tr>
          <td style="padding:10px 0;border-bottom:1px solid #E5E5EA;">
            <div style="font-weight:600;color:#1D1D1F;">${esc(it.nama)}</div>
            ${it.varian ? `<div style="font-size:12px;color:#6E6E73;margin-top:2px;">${esc(it.varian)}</div>` : ''}
          </td>
          <td style="padding:10px 8px;border-bottom:1px solid #E5E5EA;text-align:center;">${Number(it.qty || 1)}</td>
          <td style="padding:10px 0;border-bottom:1px solid #E5E5EA;text-align:right;font-variant-numeric:tabular-nums;">${esc(formatIDR(Number(it.harga || 0) * Number(it.qty || 1)))}</td>
        </tr>`
      )
      .join('');

    return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Invoice ${esc(order.nomorPesanan)} — TechCare</title>
  <style>
    body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1D1D1F;margin:0;padding:36px;background:#fff;}
    .wrap{max-width:700px;margin:0 auto;}
    .top{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:1px solid #D2D2D7;padding-bottom:20px;margin-bottom:24px;}
    .stamp{display:inline-block;padding:6px 14px;border:2px solid ${stampColor};color:${stampColor};font-weight:700;font-size:12px;letter-spacing:.06em;border-radius:8px;}
    table{width:100%;border-collapse:collapse;font-size:14px;}
    .totals{margin-top:18px;width:280px;margin-left:auto;font-size:14px;}
    .totals div{display:flex;justify-content:space-between;padding:5px 0;}
    .grand{border-top:1px solid #D2D2D7;margin-top:8px;padding-top:10px!important;font-size:16px;font-weight:700;}
    .actions{margin-top:28px;text-align:center;}
    .btn{padding:10px 20px;border-radius:980px;border:none;background:#0071E3;color:#fff;font-size:14px;cursor:pointer;}
    @media print{body{padding:16px;}.actions{display:none;}}
  </style>
</head>
<body>
  <div class="wrap">
    <div class="top">
      <div>
        <div style="font-size:22px;font-weight:700;letter-spacing:-0.02em;">TechCare</div>
        <div style="font-size:12px;color:#6E6E73;margin-top:4px;">Workshop Depok · Perangkat IT Terkurasi 32 Titik QC</div>
      </div>
      <div style="text-align:right;">
        <div class="stamp">${stampText}</div>
        <div style="font-size:13px;color:#6E6E73;margin-top:8px;">#${esc(order.nomorPesanan)}</div>
        <div style="font-size:12px;color:#6E6E73;">${esc(formatDate(order.tanggal))}</div>
      </div>
    </div>
    <div style="display:flex;justify-content:space-between;gap:20px;margin-bottom:24px;font-size:13px;">
      <div>
        <div style="color:#6E6E73;margin-bottom:4px;">Penerima</div>
        <div style="font-weight:600;">${esc(isOwnerOrAdmin ? order.customer?.nama : maskName(order.customer?.nama))}</div>
        <div style="color:#424245;">${esc(isOwnerOrAdmin ? order.customer?.alamat : maskAddress(order.customer?.alamat))}</div>
      </div>
      <div style="text-align:right;">
        <div style="color:#6E6E73;margin-bottom:4px;">Metode &amp; Kurir</div>
        <div style="font-weight:600;">${esc(order.metodeBayar || 'Transfer / QRIS')}</div>
        <div style="color:#424245;">${esc(order.kurir || 'JNE Reguler')}${order.resi ? ` · Resi ${esc(order.resi)}` : ''}</div>
      </div>
    </div>
    <table>
      <thead>
        <tr style="border-bottom:1px solid #D2D2D7;color:#6E6E73;font-size:12px;text-align:left;">
          <th style="padding:8px 0;">Produk</th>
          <th style="padding:8px;text-align:center;">Qty</th>
          <th style="padding:8px 0;text-align:right;">Subtotal</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    <div class="totals">
      <div><span style="color:#6E6E73;">Subtotal</span><span>${esc(formatIDR(order.subtotal || 0))}</span></div>
      <div><span style="color:#6E6E73;">Ongkos Kirim</span><span>${Number(order.ongkir) === 0 ? 'Gratis' : esc(formatIDR(order.ongkir || 0))}</span></div>
      ${order.kodeUnik ? `<div><span style="color:#6E6E73;">Kode Unik</span><span>+${esc(formatIDR(order.kodeUnik))}</span></div>` : ''}
      ${order.diskon ? `<div><span style="color:#1D7F3E;">Diskon</span><span style="color:#1D7F3E;">-${esc(formatIDR(order.diskon))}</span></div>` : ''}
      <div class="grand"><span>Total Tagihan</span><span>${esc(formatIDR(order.total || 0))}</span></div>
    </div>
    <p style="margin-top:36px;font-size:11px;color:#86868B;text-align:center;">Dokumen invoice resmi TechCare · Garansi toko 30–90 hari.</p>
    <div class="actions"><button class="btn" onclick="window.print()">Cetak / Simpan PDF</button></div>
  </div>
</body>
</html>`;
  };

  const handlePrintInvoice = () => {
    triggerHaptic('tap');
    window.print();
  };

  const handleAdminVerify = async (action) => {
    if (!order || adminBusy) return;
    setAdminBusy(true);
    const res = await verifyOrderPayment(order.id, action);
    setAdminBusy(false);
    if (res.success) {
      triggerHaptic('success');
      setActionMsg(action === 'approve' ? 'Pembayaran berhasil disetujui.' : 'Bukti pembayaran ditolak.');
      await loadOrder();
      setTimeout(() => setActionMsg(''), 4000);
    } else {
      triggerHaptic('error');
      setActionMsg(res.error || 'Gagal memproses verifikasi.');
    }
  };

  const handleAdminUpdateStatus = async (e) => {
    e.preventDefault();
    if (!order || adminBusy) return;
    setAdminBusy(true);
    const res = await updateOrderStatus(order.id, {
      statusKey: adminStatus,
      resi: adminResi.trim()
    });
    setAdminBusy(false);
    if (res.success) {
      triggerHaptic('success');
      setActionMsg('Status pesanan & resi berhasil diperbarui.');
      await loadOrder();
      setTimeout(() => setActionMsg(''), 4000);
    } else {
      triggerHaptic('error');
      setActionMsg(res.error || 'Gagal memperbarui status pesanan.');
    }
  };

  const handleCopy = async (text, key) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(String(text));
      }
      setCopiedField(key);
      setTimeout(() => setCopiedField(''), 2000);
    } catch {
      // Fallback silent if clipboard blocked on non-HTTPS context
    }
  };

  const handleFileChange = (e) => {
    setUploadError('');
    const file = e.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      setUploadError('Format bukti pembayaran harus JPG, PNG, atau WebP.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setUploadError('Ukuran file bukti pembayaran maksimal 4MB.');
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 800;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          setProofPreview(canvas.toDataURL('image/jpeg', 0.72));
        } else {
          setProofPreview(reader.result);
        }
      };
      img.onerror = () => setUploadError('File gambar tidak valid atau rusak.');
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const isOwnerOrAdmin = Boolean(
    order &&
      (isAdmin ||
        (isBuyer &&
          user?.email &&
          (order.userEmail || order.customer?.email || '').toLowerCase() ===
            user.email.toLowerCase()))
  );

  const handleUploadProof = async (e) => {
    e.preventDefault();
    if (!isOwnerOrAdmin || !proofPreview) return;
    setUploading(true);
    setUploadError('');
    const res = await uploadOrderPaymentProof(order.nomorPesanan, {
      proofUrl: proofPreview,
      notes
    });
    setUploading(false);
    if (res.success) {
      triggerHaptic('success');
      setOrder(res.data);
      setReplacingProof(false);
      setProofPreview('');
      setNotes('');
      setNotes('');
      setProofPreview(null);
      setActionMsg('Bukti pembayaran terkirim. Tim TechCare akan segera memverifikasi.');
      setTimeout(() => setActionMsg(''), 5000);
    } else {
      triggerHaptic('error');
      setUploadError(res.error || 'Gagal mengunggah bukti pembayaran.');
    }
  };

  const handleConfirmReceived = async () => {
    if (!isOwnerOrAdmin) return;
    if (!window.confirm('Konfirmasi bahwa unit pesanan telah diterima dalam kondisi baik?')) return;
    setConfirming(true);
    const res = await confirmOrderReceived(order.id);
    setConfirming(false);
    if (res.success && res.data) {
      setOrder(res.data);
      setReplacingProof(false);
      setProofPreview('');
      setNotes('');
      setActionMsg('Pesanan selesai. Garansi toko TechCare resmi aktif.');
    } else if (res.error) {
      setUploadError(res.error);
    }
  };

  const handleCancelOrder = async () => {
    if (!isOwnerOrAdmin) return;
    if (!window.confirm('Yakin ingin membatalkan pesanan ini? Stok unit akan dikembalikan ke katalog.')) {
      return;
    }
    setCancelling(true);
    const res = await cancelOrder(order.id);
    setCancelling(false);
    if (res.success && res.data) {
      setOrder(res.data);
      setReplacingProof(false);
      setProofPreview('');
      setNotes('');
      setActionMsg('Pesanan dibatalkan dan stok produk telah dikembalikan.');
    } else if (res.error) {
      setUploadError(res.error);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F5F7]">
        <div className="text-center space-y-3">
          <div className="w-7 h-7 border-2 border-[#0071E3] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-[13px] text-[#6E6E73]">Memuat detail pesanan...</p>
        </div>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="min-h-screen bg-[#F5F5F7] py-20 px-4 text-center">
        <div className="max-w-md mx-auto bg-white rounded-[24px] p-10 shadow-[0_1px_3px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.05] space-y-4">
          <AlertCircle size={28} strokeWidth={1.6} className="text-[#D70015] mx-auto" />
          <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-[#1D1D1F]">
            Pesanan tidak ditemukan
          </h2>
          <p className="text-[14px] text-[#6E6E73]">{error}</p>
          <div className="flex flex-wrap gap-2.5 justify-center pt-2">
            <button
              type="button"
              onClick={onBackToOrders}
              className="h-[42px] px-5 rounded-[980px] bg-[#F5F5F7] text-[#1D1D1F] text-[14px] hover:bg-[#E8E8ED] transition-colors cursor-pointer"
            >
              Kembali
            </button>
            <button
              type="button"
              onClick={onBackToShop}
              className="h-[42px] px-5 rounded-[980px] bg-[#0071E3] hover:bg-[#0077ED] text-white text-[14px] transition-colors cursor-pointer"
            >
              Lihat Katalog
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isCancelled = order.statusKey === 'cancelled';
  const isPaid = order.paymentStatus === 'paid';
  const isAwaiting = order.paymentStatus === 'awaiting_verification';
  const showUploadForm = !hasPaymentProof(order) || replacingProof;
  const isRejected = order.paymentStatus === 'rejected';
  const isShipped = order.statusKey === 'shipped';
  const isQris =
    order.paymentMethodKey === 'qris' || (order.metodeBayar || '').toLowerCase().includes('qris');
  const isMandiri =
    order.paymentMethodKey === 'bank_mandiri' ||
    (order.metodeBayar || '').toLowerCase().includes('mandiri');
  const canCancel = isOwnerOrAdmin && !isCancelled && !isPaid && !isAwaiting && order.statusKey === 'pending';
  const canUploadProof =
    isOwnerOrAdmin && !isCancelled && !isPaid && order.statusKey !== 'completed' && order.statusKey !== 'shipped';

  const steps = [
    { key: 'pending', label: 'Dipesan' },
    { key: 'awaiting_verification', label: 'Verifikasi' },
    { key: 'paid', label: 'Dibayar' },
    { key: 'processing', label: 'QC 32 Titik' },
    { key: 'shipped', label: 'Dikirim' },
    { key: 'completed', label: 'Selesai' }
  ];

  const statusOrderIndex = {
    pending: 0,
    awaiting_verification: 1,
    paid: 2,
    processing: 3,
    shipped: 4,
    completed: 5
  };
  const currentStepIdx = isCancelled ? -1 : statusOrderIndex[order.statusKey] ?? 0;
  const progressPercent = isCancelled
    ? 0
    : currentStepIdx >= steps.length - 1
    ? 100
    : Math.round(((currentStepIdx + 0.5) / steps.length) * 100);
  const statusColor = getStatusColorClass(order.statusKey || order.paymentStatus);
  const primaryItem = order.items?.[0];
  const latestEvent = order.trackingHistory?.[0];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="bg-[#F5F5F7] text-[#1D1D1F] py-6 sm:py-10 pb-16 print:bg-white print:p-0"
    >
      <div className="max-w-[880px] mx-auto px-4 sm:px-6 space-y-5 print:hidden">
        {/* Top Back Navigation */}
        <button
          type="button"
          onClick={onBackToOrders}
          className="inline-flex items-center gap-1 min-h-[40px] text-[14px] font-medium text-[#0071E3] hover:underline cursor-pointer"
        >
          <ChevronLeft size={17} strokeWidth={2} />
          <span>{backLabel}</span>
        </button>

        {actionMsg && (
          <div className="p-4 rounded-[16px] bg-white text-[#1D7F3E] text-[14px] flex items-center gap-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.05]">
            <CheckCircle2 size={16} className="shrink-0" />
            <span>{actionMsg}</span>
          </div>
        )}

        {/* 1. Apple Store Product-First Status Hero Card (Pure White on #F5F5F7) */}
        <section className="bg-white rounded-[22px] p-6 sm:p-8 shadow-[0_1px_3px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.05] space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-5">
            <div className="space-y-2 min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap text-[13px]">
                <span className={`font-semibold ${statusColor}`}>
                  {order.status || 'Diproses'}
                </span>
                {!isCancelled && (
                  <span className="text-[#86868B] tabular-nums">
                    · Tahap {currentStepIdx + 1} dari {steps.length}
                  </span>
                )}
              </div>

              <h1 className="text-[26px] sm:text-[32px] font-semibold tracking-[-0.025em] leading-[1.12] text-[#1D1D1F]">
                {latestEvent?.status || order.status || 'Pesanan Diproses'}
              </h1>

              {latestEvent?.keterangan && (
                <p className="text-[14px] text-[#6E6E73] leading-relaxed max-w-xl">
                  {latestEvent.keterangan}
                </p>
              )}

              <div className="flex items-center gap-2 flex-wrap pt-1 text-[13px] text-[#6E6E73]">
                <span className="font-medium text-[#1D1D1F] tabular-nums">#{order.nomorPesanan}</span>
                <button
                  type="button"
                  onClick={() => handleCopy(order.nomorPesanan, 'invoice')}
                  className="inline-flex items-center gap-1 text-[12px] text-[#0071E3] hover:underline cursor-pointer"
                >
                  {copiedField === 'invoice' ? <Check size={12} /> : <Copy size={12} />}
                  <span>{copiedField === 'invoice' ? 'Tersalin' : 'Salin'}</span>
                </button>
                <span>·</span>
                <span>{formatDate(order.tanggal)}</span>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={handlePrintInvoice}
                  className="h-[36px] px-4 rounded-[980px] bg-[#1D1D1F] hover:bg-[#333336] text-white text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Printer size={13} />
                  <span>Unduh Invoice (PDF)</span>
                </button>
              </div>
            </div>

            {primaryItem && (
              <div className="flex sm:flex-col items-center gap-3 sm:gap-2 shrink-0 bg-[#F5F5F7] sm:bg-transparent p-3 sm:p-0 rounded-[16px]">
                <div className="w-16 h-16 sm:w-24 sm:h-24 rounded-[16px] bg-white sm:bg-[#F5F5F7] p-2.5 flex items-center justify-center shrink-0">
                  <img
                    src={primaryItem.gambar || '/assets/products/thinkpad-x1-carbon-front.png'}
                    alt={primaryItem.nama}
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <div className="sm:hidden min-w-0">
                  <p className="text-[14px] font-semibold text-[#1D1D1F] truncate">{primaryItem.nama}</p>
                  <p className="text-[12px] text-[#6E6E73] truncate">{primaryItem.specLabel}</p>
                </div>
              </div>
            )}
          </div>

          {/* Sleek Apple Minimalist Linear Progress Bar (No cartoonish icon circles!) */}
          {isCancelled ? (
            <div className="p-4 rounded-[14px] bg-[#F5F5F7] flex items-center gap-3 text-[#D70015] text-[14px]">
              <XCircle size={18} strokeWidth={1.7} className="shrink-0" />
              <span>Pesanan dibatalkan. Stok unit telah dikembalikan ke katalog.</span>
            </div>
          ) : (
            <div className="space-y-2.5 pt-1">
              <div className="hidden sm:grid sm:grid-cols-6 gap-2">
                {steps.map((step, idx) => {
                  const done = currentStepIdx >= idx;
                  const current = currentStepIdx === idx;
                  return (
                    <span
                      key={step.key}
                      className={`text-[12px] text-center ${
                        current
                          ? 'text-[#0071E3] font-semibold'
                          : done
                          ? 'text-[#1D1D1F] font-medium'
                          : 'text-[#86868B]'
                      }`}
                    >
                      {step.label}
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          {/* Hairline Footer Row: Courier / Resi + Primary Action */}
          <div className="pt-5 border-t border-[#E5E5EA] flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
            <div className="text-[13px] space-y-0.5 min-w-0">
              <p className="font-semibold text-[#1D1D1F]">{order.kurir || 'JNE Reguler'}</p>
              <p className="text-[#6E6E73] break-all sm:break-normal">
                {order.resi ? `Resi: ${order.resi}` : 'Nomor resi akan tampil setelah proses QC selesai'}
              </p>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap">
              {order.resi && (
                <button
                  type="button"
                  onClick={() => handleCopy(order.resi, 'resi')}
                  className="flex-1 sm:flex-initial justify-center h-[40px] px-4 rounded-[980px] bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[#1D1D1F] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {copiedField === 'resi' ? <Check size={13} /> : <Copy size={13} />}
                  <span>{copiedField === 'resi' ? 'Tersalin' : 'Salin Resi'}</span>
                </button>
              )}
              {!isAdmin && isOwnerOrAdmin && isShipped && (
                <button
                  type="button"
                  disabled={confirming}
                  onClick={handleConfirmReceived}
                  className="flex-1 sm:flex-initial justify-center h-[40px] px-5 rounded-[980px] bg-[#0071E3] hover:bg-[#0077ED] text-white text-[13px] font-medium transition-colors cursor-pointer disabled:opacity-50"
                >
                  {confirming ? 'Memproses...' : 'Konfirmasi Diterima'}
                </button>
              )}
              {canCancel && (
                <button
                  type="button"
                  disabled={cancelling}
                  onClick={handleCancelOrder}
                  className="flex-1 sm:flex-initial justify-center h-[40px] px-5 rounded-[980px] border border-[#D70015] text-[#D70015] hover:bg-[#D70015] hover:text-white text-[13px] font-medium transition-colors cursor-pointer disabled:opacity-50"
                >
                  {cancelling ? 'Membatalkan...' : 'Batalkan'}
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Guest Privacy Notice */}
        {!isOwnerOrAdmin && (
          <section className="bg-white rounded-[20px] p-5 sm:p-6 shadow-[0_1px_3px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.05] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <Lock size={17} strokeWidth={1.7} className="text-[#86868B] shrink-0 mt-0.5" />
              <div className="space-y-0.5 text-[13px]">
                <p className="font-semibold text-[#1D1D1F]">Mode pelacakan terbatas</p>
                <p className="text-[#6E6E73]">
                  Data pribadi penerima disamarkan. Masuk dengan akun pemilik pesanan untuk melihat alamat lengkap atau mengelola pesanan.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => openAuthModal('login', 'Masuk dengan akun pemilik pesanan untuk melihat detail lengkap.')}
              className="h-[40px] px-5 rounded-[980px] bg-[#0071E3] hover:bg-[#0077ED] text-white text-[13px] font-medium shrink-0 self-start sm:self-auto transition-colors cursor-pointer"
            >
              Masuk
            </button>
          </section>
        )}

        {/* 2. Clean White Payment & Proof Upload Cards (Owner/Admin ONLY when unpaid) */}
        {canUploadProof && (
          <section className="grid grid-cols-1 md:grid-cols-2 items-start gap-5">
            <div className="bg-white rounded-[22px] p-6 shadow-[0_1px_3px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.05] space-y-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[18px] font-semibold tracking-[-0.015em] text-[#1D1D1F]">
                  Pembayaran
                </h2>
                {order.statusKey === 'awaiting_verification' ? (
                  <span className="text-[12px] font-semibold px-2.5 py-1 rounded-full bg-[#FF9500]/15 text-[#B25000]">
                    Menunggu verifikasi
                  </span>
                ) : countdown && !countdown.expired && (
                  <span className="text-[12px] font-medium text-[#B64400] tabular-nums">
                    Sisa {String(countdown.hours).padStart(2, '0')}:
                    {String(countdown.minutes).padStart(2, '0')}:
                    {String(countdown.seconds).padStart(2, '0')}
                  </span>
                )}
              </div>

              {isRejected && (
                <p className="text-[13px] text-[#D70015] bg-[#F5F5F7] rounded-[12px] p-3.5">
                  Bukti sebelumnya ditolak: {order.paymentNotes || 'Nominal atau bukti belum sesuai.'}
                </p>
              )}

              <div className="bg-[#F5F5F7] rounded-[18px] p-5 space-y-2">
                <span className="text-[12px] text-[#6E6E73] block">
                  Transfer tepat hingga 3 digit kode unik
                </span>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[26px] font-semibold tracking-[-0.02em] text-[#1D1D1F] tabular-nums">
                    {formatIDR(order.total)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(order.total, 'amount')}
                    className="h-[36px] px-4 bg-white hover:bg-[#E8E8ED] text-[#1D1D1F] rounded-[980px] text-[12px] font-medium inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    {copiedField === 'amount' ? <Check size={12} /> : <Copy size={12} />}
                    <span>{copiedField === 'amount' ? 'Tersalin' : 'Salin'}</span>
                  </button>
                </div>
                {order.uniqueCode > 0 && (
                  <p className="text-[12px] text-[#6E6E73]">
                    Termasuk kode unik <strong className="text-[#1D1D1F] font-semibold">+{order.uniqueCode}</strong>
                    {order.paymentDeadline ? ` · Batas ${formatDate(order.paymentDeadline)}` : ''}
                  </p>
                )}
              </div>

              {isQris ? (
                <div className="text-center space-y-3 pt-1">
                  <div className="max-w-[200px] mx-auto bg-[#F5F5F7] p-3 rounded-[18px]">
                    <img
                      src="/images/qris-blu-static.jpg"
                      alt="QRIS TechCare"
                      className="w-full h-auto object-contain rounded-xl"
                    />
                  </div>
                  <p className="text-[13px] text-[#6E6E73]">
                    Scan QRIS sebesar <strong className="text-[#1D1D1F]">{formatIDR(order.total)}</strong>.
                  </p>
                  <a
                    href="/images/qris-blu-static.jpg"
                    download={`QRIS-TechCare-${order.nomorPesanan}.jpg`}
                    className="inline-flex items-center gap-1.5 h-[34px] px-4 rounded-[980px] bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[12px] font-medium text-[#1D1D1F] transition-colors"
                  >
                    <Download size={13} strokeWidth={1.8} />
                    <span>Unduh QRIS</span>
                  </a>
                </div>
              ) : (
                <div className="pt-1 flex items-center justify-between gap-3 border-t border-[#E5E5EA] pt-4">
                  <div className="space-y-0.5">
                    <p className="text-[12px] text-[#6E6E73]">
                      {(order.metodeBayar || '').toLowerCase().includes('mandiri')
                        ? 'Bank Mandiri · Soul Nurrahman'
                        : 'Bank BRI · Soul Nurrahman'}
                    </p>
                    <p className="text-[17px] font-semibold text-[#1D1D1F] tabular-nums">
                      {(order.metodeBayar || '').toLowerCase().includes('mandiri')
                        ? '1290015349349'
                        : '044201012908535'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(
                        (order.metodeBayar || '').toLowerCase().includes('mandiri')
                          ? '1290015349349'
                          : '044201012908535',
                        'rek'
                      )
                    }
                    className="h-[36px] px-4 rounded-[980px] bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[#1D1D1F] text-[12px] font-medium cursor-pointer"
                  >
                    {copiedField === 'rek' ? 'Tersalin' : 'Salin'}
                  </button>
                </div>
              )}
            </div>

            {showUploadForm ? (
            <form
              onSubmit={handleUploadProof}
              className="bg-white rounded-[22px] p-6 shadow-[0_1px_3px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.05] space-y-4"
            >
              <div>
                <h2 className="text-[18px] font-semibold tracking-[-0.015em] text-[#1D1D1F]">
                  Bukti Transfer
                </h2>
                <p className="text-[13px] text-[#6E6E73] mt-0.5">
                  Unggah tangkapan layar transfer atau QRIS (JPG, PNG, WebP maks. 4MB).
                </p>
              </div>

              {order.paymentProofUrl && !proofPreview && (
                <div className="bg-[#F5F5F7] rounded-[16px] p-4 text-center space-y-2">
                  <img
                    src={resolvedProofUrl || order.paymentProofUrl}
                    alt="Bukti pembayaran terunggah"
                    className="max-h-36 mx-auto rounded-xl object-contain"
                  />
                  <p className="text-[12px] text-[#6E6E73]">
                    Bukti terunggah{order.paymentNotes ? ` · ${order.paymentNotes}` : ''}
                  </p>
                </div>
              )}

              {proofPreview && (
                <div className="bg-[#F5F5F7] rounded-[16px] p-4 text-center">
                  <img
                    src={proofPreview}
                    alt="Pratinjau bukti"
                    className="max-h-36 mx-auto rounded-xl object-contain"
                  />
                </div>
              )}

              <label className="block w-full bg-[#F5F5F7] hover:bg-[#E8E8ED] rounded-[14px] p-4 text-center cursor-pointer transition-colors">
                <span className="inline-flex items-center gap-2 text-[14px] text-[#0071E3] font-medium">
                  <Upload size={15} />
                  <span>{proofPreview ? 'Ganti gambar bukti' : 'Pilih gambar bukti transfer'}</span>
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>

              <input
                type="text"
                placeholder="Catatan opsional (mis. Transfer BRI a.n. Budi)"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full h-[44px] px-4 rounded-[12px] bg-[#F5F5F7] text-[14px] text-[#1D1D1F] placeholder:text-[#86868B] focus:outline-none focus:ring-2 focus:ring-[#0071E3]"
              />

              {uploadError && <p className="text-[13px] text-[#D70015]">{uploadError}</p>}

              <button
                type="submit"
                disabled={!proofPreview || uploading}
                className="w-full h-[44px] rounded-[980px] bg-[#0071E3] hover:bg-[#0077ED] disabled:opacity-40 text-white text-[14px] font-medium transition-colors cursor-pointer"
              >
                {uploading ? 'Mengirim...' : 'Kirim Bukti Pembayaran'}
              </button>
              {replacingProof && (
                <button
                  type="button"
                  onClick={() => { setReplacingProof(false); setProofPreview(''); }}
                  className="w-full h-[44px] rounded-[980px] bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[#1D1D1F] text-[14px] font-medium cursor-pointer"
                >
                  Batal ganti bukti
                </button>
              )}
            </form>
            ) : (
              <div className="bg-white rounded-[22px] p-6 shadow-[0_1px_3px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.05] space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-[18px] font-semibold tracking-[-0.015em] text-[#1D1D1F]">Menunggu verifikasi admin</h2>
                  <span className="px-2.5 py-1 rounded-full bg-[#FF9500]/15 text-[#B25000] text-[12px] font-medium whitespace-nowrap">Menunggu verifikasi</span>
                </div>
                {order.paymentProofUrl && (
                  <button
                    type="button"
                    onClick={() => setZoomProofUrl(resolvedProofUrl || order.paymentProofUrl)}
                    className="w-full bg-[#F5F5F7] hover:bg-[#ECECF0] rounded-[16px] p-4 text-center transition-colors cursor-zoom-in group"
                    aria-label="Perbesar bukti pembayaran"
                  >
                    {resolvedProofUrl ? (
                      <img
                        src={resolvedProofUrl}
                        alt="Bukti pembayaran terunggah"
                        className="max-h-48 mx-auto rounded-xl object-contain"
                      />
                    ) : (
                      <p className="text-[12px] text-[#6E6E73] py-4">Memuat pratinjau bukti pembayaran...</p>
                    )}
                    <span className="mt-2.5 inline-flex items-center gap-1.5 text-[12px] font-medium text-[#0071E3] group-hover:underline">
                      <ZoomIn size={14} />
                      <span>Ketuk untuk memperbesar bukti</span>
                    </span>
                  </button>
                )}
                <p className="text-[13px] text-[#6E6E73]">
                  Bukti pembayaran sudah diterima. Admin akan memeriksa dan memperbarui status pesanan.
                </p>
                {!isAdmin && (
                  <button
                    type="button"
                    onClick={() => setReplacingProof(true)}
                    className="w-full h-[44px] rounded-[980px] bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[#1D1D1F] text-[14px] font-medium cursor-pointer"
                  >
                    Ganti bukti
                  </button>
                )}
              </div>
            )}
          </section>
        )}

        {/* Admin Operational Controls (Full Page, Mobile & Desktop Responsive) */}
        {isAdmin && (
          <section className="bg-white rounded-[22px] p-6 sm:p-7 shadow-[0_1px_3px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.05] space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShieldCheck size={18} className="text-[#0071E3]" />
                <h2 className="text-[18px] font-semibold tracking-[-0.015em] text-[#1D1D1F]">
                  Kontrol Operasional Admin
                </h2>
              </div>
              <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-[#F5F5F7] text-[#6E6E73]">
                {order.status}
              </span>
            </div>

            {order.paymentStatus === 'awaiting_verification' && (
              <div className="p-4 rounded-[16px] bg-[#F5F5F7] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-[14px] font-semibold text-[#1D1D1F]">Verifikasi Bukti Pembayaran</p>
                  <p className="text-[12px] text-[#6E6E73]">
                    Periksa nominal &amp; tanggal transfer pada bukti di atas sebelum menyetujui.
                  </p>
                </div>
                <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={adminBusy}
                    onClick={() => handleAdminVerify('approve')}
                    className="h-[40px] px-4 rounded-[980px] bg-[#0071E3] hover:bg-[#0077ED] text-white text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 size={15} />
                    <span>Setujui</span>
                  </button>
                  <button
                    type="button"
                    disabled={adminBusy}
                    onClick={() => handleAdminVerify('reject')}
                    className="h-[40px] px-4 rounded-[980px] bg-[#D70015]/10 hover:bg-[#D70015] text-[#D70015] hover:text-white text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <XCircle size={15} />
                    <span>Tolak</span>
                  </button>
                </div>
              </div>
            )}

            {(order.paymentStatus === 'paid' ||
              ['paid', 'processing', 'shipped', 'completed'].includes(order.statusKey)) && (
              <form onSubmit={handleAdminUpdateStatus} className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3 items-end">
                <div>
                  <label className="block text-[12px] font-medium text-[#6E6E73] mb-1.5">
                    Status Pesanan
                  </label>
                  <AppleSelect
                    value={adminStatus}
                    onChange={setAdminStatus}
                    options={[
                      { value: 'paid', label: 'Pembayaran Diterima' },
                      { value: 'processing', label: 'Dikemas & QC 32 Titik' },
                      { value: 'shipped', label: 'Sedang Diantar Kurir' },
                      { value: 'completed', label: 'Selesai' },
                      { value: 'cancelled', label: 'Dibatalkan' }
                    ]}
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-[#6E6E73] mb-1.5">
                    Nomor Resi Pengiriman
                  </label>
                  <input
                    type="text"
                    value={adminResi}
                    onChange={(e) => setAdminResi(e.target.value)}
                    placeholder="Isi setelah paket dikirim (mis. JNE...)"
                    className="tc-input"
                  />
                </div>
                <button
                  type="submit"
                  disabled={adminBusy}
                  className="h-[44px] px-5 rounded-[980px] bg-[#1D1D1F] hover:bg-[#333336] text-white text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Truck size={15} />
                  <span>{adminBusy ? 'Menyimpan...' : 'Simpan Status'}</span>
                </button>
              </form>
            )}
          </section>
        )}

        {/* 3. White Inset Tracking Timeline */}
        <section className="bg-white rounded-[22px] p-6 sm:p-7 shadow-[0_1px_3px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.05] space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[18px] font-semibold tracking-[-0.015em] text-[#1D1D1F]">
              Riwayat Pelacakan
            </h2>
            <span className="text-[12px] text-[#86868B]">
              {(order.trackingHistory || []).length} pembaruan
            </span>
          </div>

          <div className="divide-y divide-[#E5E5EA]">
            {(order.trackingHistory || []).map((ev, idx) => (
              <div key={idx} className="py-3.5 first:pt-1 last:pb-0 flex flex-col sm:flex-row sm:items-start justify-between gap-1.5">
                <div className="flex items-start gap-3">
                  <span
                    className={`w-2 h-2 rounded-full mt-2 shrink-0 ${
                      idx === 0 ? 'bg-[#0071E3]' : 'bg-[#D2D2D7]'
                    }`}
                  />
                  <div className="space-y-0.5">
                    <p className={`text-[14px] ${idx === 0 ? 'font-semibold text-[#1D1D1F]' : 'font-medium text-[#424245]'}`}>
                      {ev.status}
                    </p>
                    <p className="text-[13px] text-[#6E6E73]">
                      {ev.lokasi}
                      {ev.keterangan ? ` · ${ev.keterangan}` : ''}
                    </p>
                  </div>
                </div>
                <span className="text-[12px] text-[#86868B] pl-5 sm:pl-0 shrink-0 tabular-nums">
                  {formatDate(ev.waktu)}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* 4. White Inset Order Items & Delivery Info (iOS Grouped Style) */}
        <section className="grid grid-cols-1 md:grid-cols-12 gap-5">
          <div className="md:col-span-7 bg-white rounded-[22px] p-6 shadow-[0_1px_3px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.05] space-y-5">
            <h2 className="text-[18px] font-semibold tracking-[-0.015em] text-[#1D1D1F]">
              Rincian Pesanan
            </h2>

            <div className="divide-y divide-[#E5E5EA]">
              {(order.items || []).map((item, i) => (
                <div key={i} className="py-3.5 first:pt-0 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-14 h-14 rounded-[14px] bg-[#F5F5F7] p-2 flex items-center justify-center shrink-0">
                      <img
                        src={item.gambar || '/assets/products/thinkpad-x1-carbon-front.png'}
                        alt={item.nama}
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-[#1D1D1F] truncate">{item.nama}</p>
                      <p className="text-[12px] text-[#6E6E73] truncate">
                        {[item.specLabel, item.warna].filter(Boolean).join(' · ')}
                      </p>
                      <p className="text-[12px] text-[#86868B]">
                        {item.jumlah} × {formatIDR(item.harga)}
                      </p>
                    </div>
                  </div>
                  <span className="text-[14px] font-semibold text-[#1D1D1F] shrink-0 tabular-nums">
                    {formatIDR(item.harga * item.jumlah)}
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-4 border-t border-[#E5E5EA] space-y-2 text-[13px]">
              <div className="flex justify-between text-[#6E6E73]">
                <span>Subtotal</span>
                <span className="tabular-nums text-[#1D1D1F]">{formatIDR(order.subtotal)}</span>
              </div>
              {order.diskon > 0 && (
                <div className="flex justify-between text-[#D70015] font-medium">
                  <span>Diskon ({order.kodeDiskon || 'Promo'})</span>
                  <span className="tabular-nums">-{formatIDR(order.diskon)}</span>
                </div>
              )}
              <div className="flex justify-between text-[#6E6E73]">
                <span>Ongkir ({formatWeight(order.totalWeightGram || 1000)})</span>
                <span className="tabular-nums text-[#1D1D1F]">
                  {order.ongkir > 0 ? formatIDR(order.ongkir) : 'Gratis'}
                </span>
              </div>
              {order.uniqueCode > 0 && (
                <div className="flex justify-between text-[#6E6E73]">
                  <span>Kode Unik</span>
                  <span className="tabular-nums text-[#1D1D1F]">+{formatIDR(order.uniqueCode)}</span>
                </div>
              )}
              <div className="flex justify-between text-[16px] font-semibold text-[#1D1D1F] pt-3 border-t border-[#E5E5EA]">
                <span>Total</span>
                <span className="tabular-nums">{formatIDR(order.total)}</span>
              </div>
            </div>
          </div>

          <div className="md:col-span-5 bg-white rounded-[22px] p-6 shadow-[0_1px_3px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.05] space-y-4 h-fit">
            <h2 className="text-[18px] font-semibold tracking-[-0.015em] text-[#1D1D1F]">
              Pengiriman
            </h2>
            <dl className="divide-y divide-[#E5E5EA] text-[13px]">
              <div className="py-2.5 first:pt-0 flex justify-between gap-4">
                <dt className="text-[#6E6E73] shrink-0">Penerima</dt>
                <dd className="text-[#1D1D1F] font-medium text-right">
                  {isOwnerOrAdmin ? order.customer?.nama : maskName(order.customer?.nama)}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[#6E6E73] shrink-0">WhatsApp</dt>
                <dd className="text-[#1D1D1F] text-right tabular-nums">
                  {isOwnerOrAdmin
                    ? (order.customer?.whatsapp || order.customer?.telepon || '-')
                    : maskPhone(order.customer?.whatsapp || order.customer?.telepon)}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[#6E6E73] shrink-0">Email</dt>
                <dd className="text-[#1D1D1F] text-right break-all">
                  {isOwnerOrAdmin ? order.customer?.email : maskEmail(order.customer?.email)}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[#6E6E73] shrink-0">Tujuan</dt>
                <dd className="text-[#1D1D1F] text-right">
                  {isOwnerOrAdmin
                    ? `${order.customer?.alamat}, ${order.customer?.kota} ${order.customer?.kodePos || ''}`
                    : `${order.customer?.kota || order.shippingZone || 'Indonesia'} (alamat disembunyikan)`}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[#6E6E73] shrink-0">Kurir</dt>
                <dd className="text-[#1D1D1F] text-right">{order.kurir || 'JNE Reguler'}</dd>
              </div>
              <div className="py-2.5 last:pb-0 flex items-center justify-between gap-4">
                <dt className="text-[#6E6E73] shrink-0">Garansi Unit</dt>
                <dd className="text-right space-y-1.5">
                  {order.statusKey === 'cancelled' ? (
                    <span className="text-[#6E6E73] text-[13px] block">Tidak berlaku (Dibatalkan)</span>
                  ) : ['shipped', 'completed'].includes(order.statusKey) ? (
                    <>
                      <span className="text-[#1D1D1F] font-medium block tabular-nums">
                        Aktif s.d. {formatDate(getWarrantyDeadline(order.tanggal, 90))}
                      </span>
                      {!isAdmin && isOwnerOrAdmin && (
                        <a
                          href={`https://wa.me/6285890673568?text=${encodeURIComponent(
                            `Halo TechCare, saya ingin mengajukan klaim garansi untuk pesanan #${order.nomorPesanan}.`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center h-[30px] px-3 rounded-[980px] bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[#0071E3] text-[12px] font-medium transition-colors"
                        >
                          Ajukan Klaim Garansi
                        </a>
                      )}
                    </>
                  ) : (
                    <span className="text-[#1D1D1F] font-medium block">90 hari setelah unit diterima</span>
                  )}
                </dd>
              </div>
            </dl>
          </div>
        </section>

        {showReviewBox && (
          <section className="bg-white rounded-[22px] p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.05] space-y-3">
            <h3 className="text-[15px] font-semibold text-[#1D1D1F]">Tulis Ulasan Pembeli</h3>
            <textarea
              rows={2}
              value={reviewText}
              onChange={(e) => setReviewText(e.target.value)}
              placeholder="Bagikan pengalaman Anda menggunakan unit ini..."
              className="tc-input"
            />
            <button
              type="button"
              onClick={() => {
                if (!reviewText.trim()) return;
                try {
                  const list = JSON.parse(localStorage.getItem('techcare_reviews_v1') || '[]');
                  list.push({ orderNumber: order.nomorPesanan, text: reviewText.trim(), createdAt: new Date().toISOString() });
                  localStorage.setItem('techcare_reviews_v1', JSON.stringify(list));
                } catch {}
                setReviewSaved(true);
                setShowReviewBox(false);
              }}
              className="h-[38px] px-5 rounded-[980px] bg-[#0071E3] text-white text-[13px] font-medium cursor-pointer"
            >
              Kirim Ulasan
            </button>
          </section>
        )}

        {/* Bottom Action Bar */}
        <div className="bg-white rounded-[22px] p-4 shadow-[0_1px_3px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.05] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 print:hidden">
          {isAdmin ? (
            <span className="h-[36px] px-3.5 rounded-[980px] bg-[#F5F5F7] text-[#6E6E73] text-[12px] font-medium inline-flex items-center justify-center sm:justify-start">
              Mode Tinjauan Admin
            </span>
          ) : (
            <a
              href={`https://wa.me/6285890673568?text=${encodeURIComponent(`Halo TechCare, saya ingin menanyakan pesanan ${order.nomorPesanan}`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:w-auto h-[40px] px-4 rounded-[980px] bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[#1D1D1F] text-[13px] font-medium inline-flex items-center justify-center transition-colors"
            >
              Hubungi penjual
            </a>
          )}
          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto sm:ml-auto">
            {!isAdmin && order.statusKey === 'completed' && (
              <button
                type="button"
                onClick={() => setShowReviewBox((p) => !p)}
                className="col-span-2 sm:col-span-1 h-[40px] px-4 rounded-[980px] bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[#1D1D1F] text-[13px] font-medium inline-flex items-center justify-center cursor-pointer transition-colors"
              >
                {reviewSaved ? 'Ulasan terkirim' : 'Tulis ulasan'}
              </button>
            )}
            <a
              href="/qc/TC-QC-X1C9-001"
              className={`${isAdmin ? 'col-span-2 sm:col-span-1' : ''} h-[40px] px-4 rounded-[980px] bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[#1D1D1F] text-[13px] font-medium inline-flex items-center justify-center text-center whitespace-nowrap transition-colors`}
            >
              Lihat Sertifikat QC
            </a>
            {!isAdmin && (
              <button
                type="button"
                onClick={onBackToShop}
                className="h-[40px] px-5 rounded-[980px] bg-[#0071E3] hover:bg-[#0077ED] text-white text-[13px] font-medium inline-flex items-center justify-center whitespace-nowrap cursor-pointer transition-colors"
              >
                Beli lagi
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Dedicated A4 Print Invoice View */}
      <div className="hidden print:block max-w-[740px] mx-auto p-6 bg-white text-[#1D1D1F] space-y-5">
        <div className="flex items-start justify-between border-b border-[#E5E5EA] pb-4">
          <div className="flex items-center gap-3">
            <img src="/logo-mark.png" alt="TechCare" className="w-8 h-8 object-contain" />
            <div>
              <h1 className="text-[20px] font-semibold tracking-tight leading-none">TECHCARE</h1>
              <p className="text-[11px] text-[#6E6E73] mt-1">Workshop Depok · techcare.store.id@gmail.com</p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-[11px] uppercase tracking-wider text-[#6E6E73]">Invoice Resmi</p>
            <p className="text-[15px] font-semibold tabular-nums">#{order.nomorPesanan}</p>
            <p className="text-[11px] text-[#6E6E73]">{formatDate(order.tanggal)}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 text-[12px]">
          <div className="p-3 rounded-xl bg-[#F5F5F7]">
            <p className="text-[10px] uppercase tracking-wider text-[#6E6E73] mb-1">Penerima</p>
            <p className="font-semibold">{order.customer?.nama}</p>
            <p>{order.customer?.telepon}</p>
            <p className="text-[#424245]">
              {order.customer?.alamat}, {order.customer?.kota} {order.customer?.kodePos}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-[#F5F5F7]">
            <p className="text-[10px] uppercase tracking-wider text-[#6E6E73] mb-1">Pembayaran & Pengiriman</p>
            <p className="font-semibold">{order.status}</p>
            <p>Metode: {String(order.metodePembayaran || 'QRIS / Transfer').toUpperCase()}</p>
            <p>Kurir: {order.kurir || 'JNE Reguler'}</p>
            {order.resi && <p>Resi: {order.resi}</p>}
          </div>
        </div>

        <table className="w-full text-[12px] border-collapse">
          <thead>
            <tr className="border-b border-[#D2D2D7] text-[#6E6E73] text-left">
              <th className="py-2">Produk</th>
              <th className="py-2 text-center">Qty</th>
              <th className="py-2 text-right">Harga</th>
              <th className="py-2 text-right">Subtotal</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E5EA]">
            {(order.items || []).map((item, idx) => (
              <tr key={idx}>
                <td className="py-2.5">
                  <p className="font-medium">{item.nama}</p>
                  {item.specLabel && <p className="text-[10px] text-[#6E6E73]">{item.specLabel}</p>}
                </td>
                <td className="py-2.5 text-center tabular-nums">{item.jumlah}</td>
                <td className="py-2.5 text-right tabular-nums">{formatIDR(item.harga)}</td>
                <td className="py-2.5 text-right font-medium tabular-nums">
                  {formatIDR((item.harga || 0) * (item.jumlah || 1))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="ml-auto max-w-[280px] space-y-1.5 text-[12px] pt-2 border-t border-[#E5E5EA]">
          <div className="flex justify-between">
            <span className="text-[#6E6E73]">Subtotal</span>
            <span className="tabular-nums">{formatIDR(order.subtotal)}</span>
          </div>
          {order.diskon > 0 && (
            <div className="flex justify-between text-[#1D7F3E]">
              <span>Diskon</span>
              <span className="tabular-nums">-{formatIDR(order.diskon)}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-[#6E6E73]">Ongkos Kirim</span>
            <span className="tabular-nums">{order.ongkosKirim === 0 ? 'Gratis' : formatIDR(order.ongkosKirim)}</span>
          </div>
          {(() => {
            const uniqueVal =
              order.kodeUnik ||
              order.uniqueCode ||
              Math.max(0, (order.total || 0) - (order.subtotal || 0) + (order.diskon || 0) - (order.ongkosKirim || 0));
            return uniqueVal > 0 ? (
              <div className="flex justify-between">
                <span className="text-[#6E6E73]">Kode Unik</span>
                <span className="tabular-nums">{formatIDR(uniqueVal)}</span>
              </div>
            ) : null;
          })()}
          <div className="flex justify-between text-[14px] font-semibold pt-2 border-t border-[#1D1D1F]">
            <span>Total</span>
            <span className="tabular-nums">{formatIDR(order.total)}</span>
          </div>
        </div>
      </div>

      {/* Tap-to-Zoom Lightbox for Payment Proof */}
      {zoomProofUrl && (
        <div
          onClick={() => setZoomProofUrl('')}
          className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 print:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Preview Bukti Pembayaran"
        >
          <button
            type="button"
            onClick={() => setZoomProofUrl('')}
            aria-label="Tutup preview"
            className="fixed top-5 right-5 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
          >
            <X size={20} />
          </button>
          <img
            src={zoomProofUrl}
            alt="Bukti pembayaran diperbesar"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[88vh] rounded-[20px] shadow-2xl object-contain bg-white"
          />
        </div>
      )}
    </motion.div>
  );
}
