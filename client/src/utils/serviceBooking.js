const STORAGE_KEY = 'techcare_service_bookings_v1';

export const SERVICE_TYPES = [
  'Upgrade RAM / SSD',
  'Repaste & Deep Cleaning',
  'Diagnosa & Perbaikan Hardware',
  'Uji & Sertifikasi 32 Titik QC'
];

export const WORKSHOP_SLOTS = ['09:00', '11:00', '14:00', '16:00'];

export const SERVICE_STATUSES = ['Diterima', 'Diagnosa', 'Pengerjaan', 'Selesai', 'Dibatalkan'];

export function getBookings() {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveBookings(list) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    }
  } catch {
    // ignore quota error
  }
}

export function isSlotTaken(bookings, date, slot) {
  return bookings.some(
    (b) => b.date === date && b.slot === slot && b.status !== 'Dibatalkan'
  );
}

export function createBooking({ name, phone, device, serviceType, date, slot }, existingList = null) {
  const list = Array.isArray(existingList) ? [...existingList] : getBookings();
  if (!name || !phone || !device || !date || !slot) {
    return { success: false, error: 'Semua data booking wajib diisi.' };
  }
  if (isSlotTaken(list, date, slot)) {
    return { success: false, error: `Slot ${date} pukul ${slot} sudah terisi. Pilih jadwal lain.` };
  }
  const ticket = `SRV-${Date.now().toString().slice(-6)}`;
  const entry = {
    ticket,
    name: String(name).trim(),
    phone: String(phone).trim(),
    device: String(device).trim(),
    serviceType: serviceType || SERVICE_TYPES[0],
    date,
    slot,
    status: 'Diterima',
    createdAt: new Date().toISOString()
  };
  const next = [entry, ...list];
  if (!existingList) saveBookings(next);
  return { success: true, data: entry, list: next };
}

export function findBookingByTicket(ticket, existingList = null) {
  const list = Array.isArray(existingList) ? existingList : getBookings();
  const clean = String(ticket || '').trim().toUpperCase();
  return list.find((b) => b.ticket.toUpperCase() === clean) || null;
}

export function updateBookingStatus(ticket, status, existingList = null) {
  if (!SERVICE_STATUSES.includes(status)) {
    return { success: false, error: 'Status servis tidak valid.' };
  }
  const list = Array.isArray(existingList) ? [...existingList] : getBookings();
  const clean = String(ticket || '').trim().toUpperCase();
  let found = null;
  const next = list.map((b) => {
    if (b.ticket.toUpperCase() === clean) {
      found = { ...b, status };
      return found;
    }
    return b;
  });
  if (!found) return { success: false, error: 'Tiket tidak ditemukan.' };
  if (!existingList) saveBookings(next);
  return { success: true, data: found, list: next };
}

const env = import.meta.env || {};
const API_MODE = (env.VITE_API_MODE || 'demo').toLowerCase();
const API_URL = env.VITE_API_URL || '/api';

function getToken() {
  try {
    return localStorage.getItem('techcare_auth_token_v4') || sessionStorage.getItem('techcare_auth_token_v4');
  } catch {
    return null;
  }
}

export async function fetchBookedSlotsApi(date) {
  if (API_MODE !== 'api' || !date) {
    const list = getBookings();
    return WORKSHOP_SLOTS.filter((s) => isSlotTaken(list, date, s));
  }
  try {
    const res = await fetch(`${API_URL}/services/slots?date=${encodeURIComponent(date)}`);
    const data = await res.json();
    if (res.ok && data.success && Array.isArray(data.bookedSlots)) {
      return data.bookedSlots;
    }
  } catch {
    // fallback
  }
  const list = getBookings();
  return WORKSHOP_SLOTS.filter((s) => isSlotTaken(list, date, s));
}

export async function createServiceBookingApi(payload) {
  if (API_MODE === 'api') {
    try {
      const token = getToken();
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`${API_URL}/services`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (res.ok && data.success) {
        return { success: true, data: data.booking, list: getBookings() };
      }
      if (res.status >= 400 && res.status < 500) {
        return { success: false, error: data.message || 'Slot sudah terisi atau data tidak valid.' };
      }
    } catch {
      // fallback
    }
  }
  return createBooking(payload);
}

export async function trackServiceBookingApi(ticket) {
  const clean = String(ticket || '').trim().toUpperCase();
  if (!clean) return null;
  if (API_MODE === 'api') {
    try {
      const res = await fetch(`${API_URL}/services/track?ticket=${encodeURIComponent(clean)}`);
      const data = await res.json();
      if (res.ok && data.success && data.booking) return data.booking;
      if (res.status === 404) return null;
    } catch {
      // fallback
    }
  }
  return findBookingByTicket(clean);
}

export async function fetchAdminBookingsApi() {
  if (API_MODE === 'api') {
    try {
      const token = getToken();
      const res = await fetch(`${API_URL}/admin/services`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      const data = await res.json();
      if (res.ok && data.success && Array.isArray(data.bookings)) {
        return data.bookings;
      }
    } catch {
      // fallback
    }
  }
  return getBookings();
}

export async function updateBookingStatusApi(ticket, status) {
  if (API_MODE === 'api') {
    try {
      const token = getToken();
      const res = await fetch(`${API_URL}/admin/services/${encodeURIComponent(ticket)}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ status })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const list = await fetchAdminBookingsApi();
        return { success: true, list };
      }
      return { success: false, error: data.message || 'Gagal memperbarui status.' };
    } catch {
      // fallback
    }
  }
  return updateBookingStatus(ticket, status);
}
