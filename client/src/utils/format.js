export function formatIDR(amount) {
  const number = Number(amount) || 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(number);
}

export function formatDate(dateString) {
  if (!dateString) return '-';
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return '-';
  const formatted = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta'
  }).format(date);
  return `${formatted} WIB`;
}

export function formatWeight(grams) {
  const g = Number(grams) || 0;
  if (g >= 1000) {
    return `${(g / 1000).toFixed(g % 1000 === 0 ? 0 : 1)} kg`;
  }
  return `${g} gram`;
}

export function hasPaymentProof(order) {
  return order?.statusKey === 'awaiting_verification' || Boolean(order?.paymentProofUrl);
}

export function getPaymentDeadline(createdAt) {
  const baseMs = createdAt ? new Date(createdAt).getTime() : Date.now();
  const validMs = Number.isNaN(baseMs) ? Date.now() : baseMs;
  return new Date(validMs + 24 * 60 * 60 * 1000).toISOString();
}

export function calculateOrderTotals({ subtotal = 0, discount = 0, shippingCost = 0, uniqueCode = 0 }) {
  const cleanSub = Math.max(0, Math.round(Number(subtotal) || 0));
  const cleanDisc = Math.max(0, Math.round(Number(discount) || 0));
  const cleanShip = Math.max(0, Math.round(Number(shippingCost) || 0));
  const cleanUnique = Math.max(0, Math.round(Number(uniqueCode) || 0));
  return Math.max(0, cleanSub - cleanDisc + cleanShip + cleanUnique);
}

export function getWarrantyDeadline(createdAt, days = 90) {
  const baseMs = createdAt ? new Date(createdAt).getTime() : Date.now();
  const validMs = Number.isNaN(baseMs) ? Date.now() : baseMs;
  return new Date(validMs + days * 24 * 60 * 60 * 1000).toISOString();
}

export function maskPhone(phone) {
  const s = String(phone || '').trim();
  if (!s) return '-';
  if (s.length <= 6) return '***';
  return `${s.slice(0, 4)}****${s.slice(-3)}`;
}

export function getRemainingTime(deadlineIso) {
  if (!deadlineIso) return null;
  const diff = new Date(deadlineIso).getTime() - Date.now();
  if (diff <= 0) {
    return { expired: true, text: 'Batas waktu habis', hours: 0, minutes: 0, seconds: 0 };
  }
  const hours = Math.floor(diff / (1000 * 60 * 60));
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  const seconds = Math.floor((diff % (1000 * 60)) / 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return {
    expired: false,
    hours,
    minutes,
    seconds,
    text: `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
  };
}

// Map order & payment status to clean Indonesian labels & badges
export function getStatusBadge(status) {
  switch (status) {
    case 'pending':
      return { label: 'Menunggu Bayar', bg: 'bg-amber-50 text-amber-800 border-amber-200' };
    case 'awaiting_verification':
      return { label: 'Menunggu Verifikasi', bg: 'bg-sky-50 text-sky-800 border-sky-200' };
    case 'paid':
      return { label: 'Dibayar', bg: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
    case 'processing':
      return { label: 'Dikemas & QC', bg: 'bg-indigo-50 text-indigo-800 border-indigo-200' };
    case 'shipped':
      return { label: 'Dikirim', bg: 'bg-purple-50 text-purple-800 border-purple-200' };
    case 'completed':
      return { label: 'Selesai', bg: 'bg-emerald-100 text-emerald-900 border-emerald-300' };
    case 'rejected':
      return { label: 'Pembayaran Ditolak', bg: 'bg-rose-50 text-rose-800 border-rose-200' };
    case 'cancelled':
      return { label: 'Dibatalkan', bg: 'bg-neutral-100 text-neutral-600 border-neutral-300' };
    default:
      return { label: status || 'Diproses', bg: 'bg-neutral-50 text-neutral-700 border-neutral-200' };
  }
}
