export const AUDIT_STORAGE_KEY = 'techcare_audit_logs_v1';

export function detectDeviceSummary(uaOverride, viewportOverride) {
  const ua =
    typeof uaOverride === 'string'
      ? uaOverride
      : typeof navigator !== 'undefined'
      ? navigator.userAgent || ''
      : 'Node';
  const browser = /Edg\//i.test(ua)
    ? 'Edge'
    : /OPR\//i.test(ua)
    ? 'Opera'
    : /Chrome\//i.test(ua) && !/Edg\//i.test(ua)
    ? 'Chrome'
    : /Firefox\//i.test(ua)
    ? 'Firefox'
    : /Safari\//i.test(ua) && !/Chrome\//i.test(ua)
    ? 'Safari'
    : 'Browser';
  const os = /iPhone|iPad|iPod/i.test(ua)
    ? 'iOS'
    : /Android/i.test(ua)
    ? 'Android'
    : /Windows/i.test(ua)
    ? 'Windows'
    : /Mac OS X|Macintosh/i.test(ua)
    ? 'macOS'
    : /Linux/i.test(ua)
    ? 'Linux'
    : 'OS';
  const vp =
    viewportOverride ||
    (typeof window !== 'undefined' && window.innerWidth
      ? `${window.innerWidth}×${window.innerHeight}`
      : '');
  return vp ? `${browser} · ${os} (${vp})` : `${browser} · ${os}`;
}

export function getLocationHost() {
  if (typeof window === 'undefined') return 'server';
  return window.location.host || window.location.hostname || 'localhost';
}

export function loadAuditLogs() {
  try {
    if (typeof localStorage === 'undefined') return [];
    const saved = JSON.parse(localStorage.getItem(AUDIT_STORAGE_KEY) || '[]');
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

export function appendAuditLog({
  aksi,
  target = '-',
  aktor = 'System',
  role = 'system',
  lokasi,
  perangkat
}) {
  const entry = {
    id: `AUD-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    aksi: String(aksi || 'EVENT'),
    target: String(target || '-'),
    aktor: String(aktor || 'System'),
    role: String(role || 'system'),
    lokasi: lokasi || getLocationHost(),
    perangkat: perangkat || detectDeviceSummary(),
    waktu: new Date().toISOString()
  };
  try {
    if (typeof localStorage !== 'undefined') {
      const current = loadAuditLogs();
      const next = [entry, ...current].slice(0, 200);
      localStorage.setItem(AUDIT_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // Abaikan jika quota localStorage penuh
  }
  return entry;
}
