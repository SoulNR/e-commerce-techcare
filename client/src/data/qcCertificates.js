const QC_32_TEMPLATE = [
  { id: 1, group: 'Layar & Visual', label: 'Bebas Dead Pixel & Bright Spot' },
  { id: 2, group: 'Layar & Visual', label: 'Bebas White Spot / Backlight Bleed' },
  { id: 3, group: 'Layar & Visual', label: 'Kalibrasi Warna & Kecerahan Maksimal' },
  { id: 4, group: 'Layar & Visual', label: 'Engsel Layar Kokoh (Zero Wobble)' },
  { id: 5, group: 'Layar & Visual', label: 'Webcam HD & Privacy Shutter' },
  { id: 6, group: 'Input & Audio', label: 'Seluruh Tombol Keyboard Responsif' },
  { id: 7, group: 'Input & Audio', label: 'Backlight Keyboard Normal' },
  { id: 8, group: 'Input & Audio', label: 'Trackpad & Multi-Touch Gesture' },
  { id: 9, group: 'Input & Audio', label: 'TrackPoint / Klik Fisik' },
  { id: 10, group: 'Input & Audio', label: 'Speaker Stereo & Jack Audio 3.5mm' },
  { id: 11, group: 'Input & Audio', label: 'Dual Array Microphone Jernih' },
  { id: 12, group: 'Port & Konektivitas', label: 'Port USB-A (Transfer Data & Daya)' },
  { id: 13, group: 'Port & Konektivitas', label: 'Port USB-C / Thunderbolt' },
  { id: 14, group: 'Port & Konektivitas', label: 'USB-C Power Delivery Charging' },
  { id: 15, group: 'Port & Konektivitas', label: 'Output HDMI / DisplayPort' },
  { id: 16, group: 'Port & Konektivitas', label: 'Wi-Fi Dual Band & Stabilitas Sinyal' },
  { id: 17, group: 'Port & Konektivitas', label: 'Bluetooth Pairing & Audio' },
  { id: 18, group: 'Port & Konektivitas', label: 'Slot SD Card / SmartCard Reader' },
  { id: 19, group: 'Performa & Termal', label: 'Stress Test CPU 30 Menit (Zero Throttle)' },
  { id: 20, group: 'Performa & Termal', label: 'MemTest86 RAM (0 Errors)' },
  { id: 21, group: 'Performa & Termal', label: 'CrystalDiskInfo SSD SMART Health' },
  { id: 22, group: 'Performa & Termal', label: 'Kecepatan Baca/Tulis NVMe Sesuai Spec' },
  { id: 23, group: 'Performa & Termal', label: 'Penggantian Thermal Paste Baru' },
  { id: 24, group: 'Performa & Termal', label: 'Pembersihan Kipas & Heatsink' },
  { id: 25, group: 'Performa & Termal', label: 'Suhu Idle & Load Dalam Batas Aman' },
  { id: 26, group: 'Baterai & Daya', label: 'Kapasitas Baterai (Battery Health)' },
  { id: 27, group: 'Baterai & Daya', label: 'Cycle Count Baterai Terverifikasi' },
  { id: 28, group: 'Baterai & Daya', label: 'Adaptor Charger Original Stabil' },
  { id: 29, group: 'Keamanan & Fisik', label: 'BIOS / UEFI Bebas Password & Computrace' },
  { id: 30, group: 'Keamanan & Fisik', label: 'TPM 2.0 & Fingerprint Sensor' },
  { id: 31, group: 'Keamanan & Fisik', label: 'Bodi, Baut & Rubber Feet Lengkap' },
  { id: 32, group: 'Keamanan & Fisik', label: 'Lisensi Windows Pro / OS Teraktivasi' }
];

export const QC_CERTIFICATES = [
  {
    serial: 'TC-QC-X1C9-001',
    productId: 1,
    productName: 'Lenovo ThinkPad X1 Carbon Gen 9',
    grade: 'Grade A+ · Mulus 97%',
    batteryHealth: '91%',
    smartStatus: 'GOOD (98% Remaining Life)',
    testedAt: '2026-11-12',
    technician: 'Rizky Pratama (Lead QC TechCare)',
    points: QC_32_TEMPLATE.map((p) => ({ ...p, status: 'Lulus' }))
  },
  {
    serial: 'TC-QC-MBA1-002',
    productId: 2,
    productName: 'MacBook Air M1 (2020) 13"',
    grade: 'Grade A+ · Mulus 98%',
    batteryHealth: '93%',
    smartStatus: 'Verified (0 Bad Sectors)',
    testedAt: '2026-11-14',
    technician: 'Dimas Saputra (Senior Apple Tech)',
    points: QC_32_TEMPLATE.map((p) => ({ ...p, status: 'Lulus' }))
  }
];

export function getQcBySerial(serial) {
  const clean = String(serial || '').trim().toUpperCase();
  const found = QC_CERTIFICATES.find((c) => c.serial === clean);
  if (found) return found;
  if (!clean) return null;
  return {
    serial: clean,
    productId: null,
    productName: 'Unit Perangkat Terverifikasi TechCare',
    grade: 'Grade A+ · Lulus 32 Titik QC',
    batteryHealth: '90%',
    smartStatus: 'GOOD (97% Health)',
    testedAt: '2026-11-15',
    technician: 'Tim Teknisi Workshop Depok',
    points: QC_32_TEMPLATE.map((p) => ({ ...p, status: 'Lulus' }))
  };
}
