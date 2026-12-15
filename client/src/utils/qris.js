/**
 * EMVCo QRIS Dynamic Payload Generator (CRC-16/CCITT-FALSE)
 * Membaca payload statis dari VITE_QRIS_STATIC, mengubah tag 01 -> 12 (dinamis),
 * menyisipkan tag 54 (Transaction Amount), dan menghitung ulang CRC16 (tag 63).
 */
export function crc16CcittFalse(str) {
  let crc = 0xffff;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function getEnvStaticQris() {
  try {
    return (typeof import.meta !== 'undefined' && import.meta.env?.VITE_QRIS_STATIC) || '';
  } catch {
    return '';
  }
}

export function parseTlv(payload) {
  const tags = {};
  let i = 0;
  const s = String(payload || '');
  while (i + 4 <= s.length) {
    const tag = s.slice(i, i + 2);
    const len = parseInt(s.slice(i + 2, i + 4), 10);
    if (Number.isNaN(len) || i + 4 + len > s.length) break;
    tags[tag] = s.slice(i + 4, i + 4 + len);
    i += 4 + len;
  }
  return tags;
}

export function buildDynamicQris(amount, staticQris = getEnvStaticQris()) {
  const raw = String(staticQris || '').trim();
  if (!raw) return null;

  const cleanAmt = Math.max(0, Math.round(Number(amount) || 0));
  const amtStr = String(cleanAmt);
  const tag54 = `54${String(amtStr.length).padStart(2, '0')}${amtStr}`;

  const baseWithoutCrc = raw.replace(/6304[0-9A-Fa-f]{4}$/, '').replace(/6304$/, '');
  const withDynamicPoint = baseWithoutCrc.replace(/^000201010211/, '000201010212');
  const payloadNoCrc = `${withDynamicPoint}${tag54}6304`;
  return `${payloadNoCrc}${crc16CcittFalse(payloadNoCrc)}`;
}
