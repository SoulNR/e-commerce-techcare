const STORAGE_PREFIX = 'techcare_addresses_v1_';

function getStorageKey(userId) {
  return `${STORAGE_PREFIX}${userId || 'guest'}`;
}

export function loadSavedAddresses(userId) {
  try {
    if (typeof localStorage === 'undefined') return [];
    const key = getStorageKey(userId);
    const raw = localStorage.getItem(key);
    if (raw === null) {
      if (userId === 'usr-buyer-1') {
        const initial = [
          {
            id: 'addr-demo-1',
            label: 'Rumah',
            name: 'Budi Santoso',
            phone: '081298765432',
            address: 'Jl. Kemang Raya No. 28, Bangka, Mampang Prapatan',
            city: 'Jakarta Selatan',
            postalCode: '12730',
            zoneId: 'jabodetabek',
            isPrimary: true
          }
        ];
        localStorage.setItem(key, JSON.stringify(initial));
        return initial;
      }
      return [];
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveSavedAddresses(userId, list) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(getStorageKey(userId), JSON.stringify(Array.isArray(list) ? list : []));
  } catch {
    // Abaikan jika quota localStorage penuh
  }
}

export function upsertSavedAddress(list, entry) {
  const safeList = Array.isArray(list) ? [...list] : [];
  const makePrimary = Boolean(entry.isPrimary) || safeList.length === 0;
  const normalized = {
    id: entry.id || `addr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    label: String(entry.label || 'Alamat').trim().slice(0, 30),
    name: String(entry.name || '').trim(),
    phone: String(entry.phone || '').trim(),
    address: String(entry.address || '').trim(),
    city: String(entry.city || '').trim(),
    postalCode: String(entry.postalCode || '').trim(),
    zoneId: entry.zoneId || 'jabodetabek',
    isPrimary: makePrimary
  };

  const idx = safeList.findIndex((a) => a.id === normalized.id);
  let next =
    idx >= 0
      ? safeList.map((a, i) => (i === idx ? normalized : a))
      : [...safeList, normalized];

  if (makePrimary) {
    next = next.map((a) => ({ ...a, isPrimary: a.id === normalized.id }));
  }

  return next.sort((a, b) => Number(Boolean(b.isPrimary)) - Number(Boolean(a.isPrimary)));
}

export function setPrimaryAddress(list, id) {
  const safeList = Array.isArray(list) ? list : [];
  return safeList
    .map((a) => ({ ...a, isPrimary: a.id === id }))
    .sort((a, b) => Number(Boolean(b.isPrimary)) - Number(Boolean(a.isPrimary)));
}

export function deleteSavedAddress(list, id) {
  const safeList = (Array.isArray(list) ? list : []).filter((a) => a.id !== id);
  if (safeList.length > 0 && !safeList.some((a) => a.isPrimary)) {
    safeList[0] = { ...safeList[0], isPrimary: true };
  }
  return safeList;
}

export function detectShippingZoneId({ city = '', state = '' } = {}) {
  const text = `${city} ${state}`.toLowerCase();
  if (
    /jakarta|bogor|depok|tangerang|bekasi/.test(text)
  ) {
    return 'jabodetabek';
  }
  if (/jawa barat|west java|banten|bandung|cirebon|serang|cilegon|sukabumi|tasikmalaya|karawang|garut/.test(text)) {
    return 'jabar_banten';
  }
  if (/jawa tengah|central java|yogyakarta|jogja|diy|semarang|solo|surakarta|magelang|purwokerto|tegal|pekalongan/.test(text)) {
    return 'jateng_diy';
  }
  if (/jawa timur|east java|surabaya|malang|sidoarjo|kediri|gresik|jember|banyuwangi|madiun/.test(text)) {
    return 'jatim';
  }
  if (/sumatera|sumatra|aceh|medan|riau|pekanbaru|batam|kepulauan riau|jambi|bengkulu|palembang|lampung|padang|bangka/.test(text)) {
    return 'sumatera';
  }
  if (/bali|denpasar|badung|nusa tenggara|lombok|mataram|kupang|ntb|ntt/.test(text)) {
    return 'bali_nusra';
  }
  if (/kalimantan|borneo|balikpapan|samarinda|pontianak|banjarmasin|palangkaraya|tarakan/.test(text)) {
    return 'kalimantan';
  }
  if (/sulawesi|makassar|manado|kendari|palu|gorontalo|maluku|ambon|papua|jayapura|sorong/.test(text)) {
    return 'sulawesi_papua';
  }
  return 'jabodetabek';
}

export function formatNominatimAddress(data) {
  const addr = data?.address || {};
  const streetParts = [addr.road, addr.house_number].filter(Boolean).join(' ');
  const areaParts = [
    streetParts || addr.neighbourhood || addr.hamlet,
    addr.suburb || addr.village,
    addr.city_district || addr.district
  ].filter(Boolean);
  const city =
    addr.city ||
    addr.town ||
    addr.county ||
    addr.municipality ||
    addr.state_district ||
    '';
  const state = addr.state || addr.region || '';
  const postalCode = addr.postcode || '';
  const zoneId = detectShippingZoneId({ city, state });

  return {
    address: areaParts.join(', ') || data?.display_name || '',
    city: city.replace(/^Kota\s+/i, '').replace(/^Kabupaten\s+/i, 'Kab. '),
    postalCode,
    zoneId
  };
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

export async function fetchAddressesApi(userId) {
  const token = getToken();
  if (API_MODE !== 'api' || !token) return loadSavedAddresses(userId);
  try {
    const res = await fetch(`${API_URL}/auth/addresses`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const data = await res.json();
    if (res.ok && data.success && Array.isArray(data.addresses)) {
      saveSavedAddresses(userId, data.addresses);
      return data.addresses;
    }
  } catch {
    // fallback to local cache
  }
  return loadSavedAddresses(userId);
}

export async function saveAddressApi(userId, entry) {
  const token = getToken();
  if (API_MODE === 'api' && token) {
    try {
      const res = await fetch(`${API_URL}/auth/addresses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(entry)
      });
      const data = await res.json();
      if (res.ok && data.success && Array.isArray(data.addresses)) {
        saveSavedAddresses(userId, data.addresses);
        return data.addresses;
      }
    } catch {
      // fallback
    }
  }
  const next = upsertSavedAddress(loadSavedAddresses(userId), entry);
  saveSavedAddresses(userId, next);
  return next;
}

export async function setPrimaryAddressApi(userId, id) {
  const token = getToken();
  if (API_MODE === 'api' && token) {
    try {
      const res = await fetch(`${API_URL}/auth/addresses/${encodeURIComponent(id)}/primary`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok && data.success && Array.isArray(data.addresses)) {
        saveSavedAddresses(userId, data.addresses);
        return data.addresses;
      }
    } catch {
      // fallback
    }
  }
  const next = setPrimaryAddress(loadSavedAddresses(userId), id);
  saveSavedAddresses(userId, next);
  return next;
}

export async function deleteAddressApi(userId, id) {
  const token = getToken();
  if (API_MODE === 'api' && token) {
    try {
      const res = await fetch(`${API_URL}/auth/addresses/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok && data.success && Array.isArray(data.addresses)) {
        saveSavedAddresses(userId, data.addresses);
        return data.addresses;
      }
    } catch {
      // fallback
    }
  }
  const next = deleteSavedAddress(loadSavedAddresses(userId), id);
  saveSavedAddresses(userId, next);
  return next;
}
