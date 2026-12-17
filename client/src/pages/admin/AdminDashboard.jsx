import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import writeXlsxFile from 'write-excel-file/browser';
import AuthProofImg from '../../components/AuthProofImg';
import {
  Plus,
  Tag,
  RefreshCw,
  X,
  Package,
  ShoppingBag,
  Trash2,
  Edit3,
  Check,
  ShieldCheck,
  LogOut,
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Truck,
  MapPin,
  AlertTriangle,
  Users,
  FolderKanban,
  Search,
  Eye,
  UserPlus,
  BarChart3,
  TrendingUp,
  Clock,
  Download,
  Upload
} from 'lucide-react';
import AppleSelect from '../../components/AppleSelect';
import { appendAuditLog, detectDeviceSummary, getLocationHost } from '../../utils/audit';
import {
  getBookings,
  fetchAdminBookingsApi,
  createServiceBookingApi,
  updateBookingStatusApi,
  SERVICE_TYPES,
  WORKSHOP_SLOTS,
  SERVICE_STATUSES
} from '../../utils/serviceBooking';
import {
  getProducts,
  getCollections,
  createCollection,
  updateCollection,
  deleteCollection,
  getOrders,
  getDiscounts,
  createDiscount,
  toggleDiscountStatus,
  updateOrderStatus,
  verifyOrderPayment,
  createProduct,
  updateProduct,
  deleteProduct
} from '../../services/api';
import { formatIDR, formatDate, formatWeight, getStatusBadge } from '../../utils/format';
import { useAuth } from '../../context/AuthContext';
import Reveal from '../../components/Reveal';

const IMAGE_PRESETS = [
  { label: 'Laptop ThinkPad X1 Carbon', value: '/images/products/thinkpad-x1-carbon-front.jpg' },
  { label: 'Laptop MacBook Air M1', value: '/images/products/macbook-air-m1.jpg' },
  { label: 'Laptop ASUS ZenBook 14', value: '/images/products/asus-zenbook-14-oled.jpg' },
  { label: 'Laptop Dell Latitude 7420', value: '/images/products/dell-latitude-7420.jpg' },
  { label: 'RAM Desktop Corsair Vengeance', value: '/images/products/corsair-vengeance-ram.jpg' },
  { label: 'RAM Laptop Kingston FURY SODIMM', value: '/images/products/kingston-fury-sodimm-ram.jpg' },
  { label: 'SSD Samsung 990 PRO NVMe', value: '/images/products/samsung-990-pro-heatsink.png' },
  { label: 'Monitor LG UltraGear 27" IPS', value: '/images/products/lg-ultragear-27-ips.jpg' },
  { label: 'Monitor MSI MAG 34" Curved', value: '/images/products/msi-mag-341cqp-qd-oled.webp' },
  { label: 'Mouse Logitech MX Master 3S', value: '/images/products/logitech-mx-master-3s-graphite.png' },
  { label: 'Keyboard Fantech MAXFIT81', value: '/images/products/fantech-maxfit81-frost.webp' },
  { label: 'Keyboard ASUS ROG Azoth', value: '/images/products/asus-rog-azoth-2.png' }
];

export default function AdminDashboard({ onBackToShop, onViewOrder }) {
  const { user, logout, getUsers, updateUserRole, toggleUserActive, deleteUserByAdmin, createUserByAdmin } = useAuth();
  const [activeTab, setActiveTab] = useState('orders');

  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState([]);
  const [collections, setCollections] = useState([]);
  const [discounts, setDiscounts] = useState([]);
  const [usersList, setUsersList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');
  const [detailOrderModal, setDetailOrderModal] = useState(null);
  const [detailAuditModal, setDetailAuditModal] = useState(null);
  const [editingDiscountId, setEditingDiscountId] = useState(null);

  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');
  const [ordersPage, setOrdersPage] = useState(1);
  const ORDERS_PER_PAGE = 15;
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('all');
  const [userPage, setUserPage] = useState(1);
  const [serviceBookings, setServiceBookings] = useState(() => getBookings());
  const [serviceSearch, setServiceSearch] = useState('');
  const [serviceStatusFilter, setServiceStatusFilter] = useState('all');
  const [showAddServiceForm, setShowAddServiceForm] = useState(false);
  const [newServiceForm, setNewServiceForm] = useState(() => ({
    name: '',
    phone: '',
    device: '',
    serviceType: SERVICE_TYPES[0],
    date: new Date().toISOString().slice(0, 10),
    slot: WORKSHOP_SLOTS[0],
    notes: ''
  }));
  const [auditLogs, setAuditLogs] = useState(() => {
    if ((import.meta.env.VITE_API_MODE || 'demo').toLowerCase() === 'api') return [];
    try {
      const saved = JSON.parse(localStorage.getItem('techcare_audit_logs_v1') || '[]');
      if (Array.isArray(saved) && saved.length > 0) return saved;
      const seed = [
        { id: 1731840001, waktu: '2026-11-18T08:12:00.000Z', aktor: 'Admin TechCare', aksi: 'Verifikasi Pembayaran', target: '#TC-261115-4310 (Rp 997.319)' },
        { id: 1731840002, waktu: '2026-11-17T14:15:00.000Z', aktor: 'Admin TechCare', aksi: 'Update Resi Kurir', target: '#TC-261117-9102 · JNE9812739182ID' },
        { id: 1731840003, waktu: '2026-11-16T10:30:00.000Z', aktor: 'Admin TechCare', aksi: 'Update Stok Produk', target: 'Lenovo ThinkPad X1 Carbon Gen 9 (5 unit)' },
        { id: 1731840004, waktu: '2026-11-15T09:05:00.000Z', aktor: 'Admin TechCare', aksi: 'Aktifkan Kupon Promo', target: 'TECHCARE10 (Diskon 10%)' }
      ];
      localStorage.setItem('techcare_audit_logs_v1', JSON.stringify(seed));
      return seed;
    } catch {
      return [];
    }
  });

  const recordAudit = (aksi, target) => {
    const entry = appendAuditLog({
      aksi,
      target: String(target || ''),
      aktor: user?.email ? `${user.name || 'Admin'} (${user.email})` : 'admin@techcare.id',
      role: user?.role || 'admin',
      lokasi: getLocationHost(),
      perangkat: detectDeviceSummary()
    });
    setAuditLogs((prev) => [entry, ...prev].slice(0, 200));
    if ((import.meta.env?.VITE_API_MODE || '').toLowerCase() === 'api') {
      const token = localStorage.getItem('techcare_auth_token_v4');
      if (token) {
        fetch(`${import.meta.env?.VITE_API_URL || '/api'}/admin/audit-logs`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ aksi: entry.aksi, target: entry.target, perangkat: entry.perangkat })
        }).catch(() => {});
      }
    }
  };

  const triggerCsvDownload = (filename, header, rows) => {
    const escCsv = (val) => {
      const s = String(val ?? '');
      const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const csv = '\uFEFF' + [header, ...rows].map((r) => r.map(escCsv).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 60000);
  };

  const handleExportOrdersCsv = () => {
    if (filteredOrders.length === 0) {
      showToast('Tidak ada data pesanan pada filter ini untuk diexport.');
      return;
    }
    const header = ['Invoice', 'Tanggal (WIB)', 'Pembeli', 'Produk', 'Metode Bayar', 'Kurir', 'Resi', 'Total', 'Status'];
    const rows = filteredOrders.map((o) => [
      o.nomorPesanan,
      formatDate(o.tanggal),
      o.customer?.nama || '-',
      (o.items || []).map((i) => `${i.nama} (${i.jumlah || i.qty || 1}x)`).join('; '),
      o.metodeBayar || '-',
      o.kurir || '-',
      o.resi || '-',
      o.total || 0,
      o.status || o.statusKey
    ]);
    triggerCsvDownload(
      `laporan-penjualan-techcare-${new Date().toISOString().slice(0, 10)}.csv`,
      header,
      rows
    );
    recordAudit('Export Laporan CSV', `${rows.length} pesanan`);
    showToast(`Laporan CSV (${rows.length} pesanan) berhasil diunduh.`);
  };

  const handleExportOrdersExcel = async () => {
    if (filteredOrders.length === 0) {
      showToast('Tidak ada data pesanan pada filter ini untuk diexport.');
      return;
    }
    const headerRow = [
      { value: 'Invoice', fontWeight: 'bold', backgroundColor: '#F5F5F7' },
      { value: 'Tanggal (WIB)', fontWeight: 'bold', backgroundColor: '#F5F5F7' },
      { value: 'Pembeli', fontWeight: 'bold', backgroundColor: '#F5F5F7' },
      { value: 'Produk', fontWeight: 'bold', backgroundColor: '#F5F5F7' },
      { value: 'Metode Bayar', fontWeight: 'bold', backgroundColor: '#F5F5F7' },
      { value: 'Kurir', fontWeight: 'bold', backgroundColor: '#F5F5F7' },
      { value: 'Resi', fontWeight: 'bold', backgroundColor: '#F5F5F7' },
      { value: 'Total (Rp)', fontWeight: 'bold', backgroundColor: '#F5F5F7' },
      { value: 'Status', fontWeight: 'bold', backgroundColor: '#F5F5F7' }
    ];
    const dataRows = filteredOrders.map((o) => [
      { type: String, value: String(o.nomorPesanan || '-') },
      { type: String, value: formatDate(o.tanggal) },
      { type: String, value: String(o.customer?.nama || '-') },
      {
        type: String,
        value: (o.items || []).map((i) => `${i.nama} (${i.jumlah || i.qty || 1}x)`).join('; ') || '-'
      },
      { type: String, value: String(o.metodeBayar || '-') },
      { type: String, value: String(o.kurir || '-') },
      { type: String, value: String(o.resi || '-') },
      { type: Number, value: Number(o.total || 0), format: '#,##0' },
      { type: String, value: String(o.status || o.statusKey || '-') }
    ]);
    const columns = [
      { width: 20 },
      { width: 24 },
      { width: 22 },
      { width: 38 },
      { width: 20 },
      { width: 26 },
      { width: 20 },
      { width: 16 },
      { width: 22 }
    ];
    const fileName = `laporan-penjualan-techcare-${new Date().toISOString().slice(0, 10)}.xlsx`;
    await writeXlsxFile(
      [headerRow, ...dataRows],
      { columns, fontFamily: 'Arial', fontSize: 11 },
      { worker: false }
    ).toFile(fileName);
    recordAudit('Export Laporan Excel (.xlsx)', `${filteredOrders.length} pesanan`);
    showToast(`Laporan Excel (${filteredOrders.length} pesanan) berhasil diunduh.`);
  };

  const handleExportProductsCsv = () => {
    const header = ['id', 'nama', 'brand', 'kategori_slug', 'harga', 'stok', 'berat_gram', 'tagline'];
    const rows = products.map((p) => {
      const col = collections.find((c) => Number(c.id) === Number(p.collectionId));
      return [
        p.id,
        p.nama,
        p.brand || 'TECHCARE',
        col?.slug || 'laptop-second',
        Number(p.harga) || 0,
        Number(p.stok) || 0,
        Number(p.beratGram) || 1000,
        p.tagline || ''
      ];
    });
    triggerCsvDownload(
      `katalog-produk-techcare-${new Date().toISOString().slice(0, 10)}.csv`,
      header,
      rows
    );
    recordAudit('Export Katalog Produk CSV', `${rows.length} produk`);
    showToast(`Katalog CSV (${rows.length} produk) berhasil diunduh.`);
  };

  const handleImportProductsCsv = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast('Ukuran file CSV maksimal 2 MB.');
      return;
    }

    const parseCsvLine = (line) => {
      const out = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i += 1) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') {
            cur += '"';
            i += 1;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (ch === ',' && !inQuotes) {
          out.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      out.push(cur.trim());
      return out;
    };

    try {
      const text = (await file.text()).replace(/^\uFEFF/, '');
      const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
      if (lines.length < 2) {
        showToast('File CSV kosong atau tidak memiliki baris data.');
        return;
      }
      const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
      const idx = (key) => headers.indexOf(key);
      if (idx('nama') === -1 || idx('harga') === -1) {
        showToast('Format CSV tidak valid: wajib memiliki kolom "nama" dan "harga".');
        return;
      }

      let created = 0;
      let updated = 0;
      for (let r = 1; r < lines.length && r <= 200; r += 1) {
        const cols = parseCsvLine(lines[r]);
        const nama = cols[idx('nama')] || '';
        const harga = Number(String(cols[idx('harga')] || '').replace(/[^\d]/g, ''));
        if (!nama || !Number.isFinite(harga) || harga <= 0) continue;

        const rawId = idx('id') !== -1 ? Number(cols[idx('id')]) : NaN;
        const brand = (idx('brand') !== -1 && cols[idx('brand')]) || 'TECHCARE';
        const slug = idx('kategori_slug') !== -1 ? cols[idx('kategori_slug')] : '';
        const col = collections.find((c) => c.slug === slug) || collections[0];
        const stok = idx('stok') !== -1 ? Math.max(0, parseInt(cols[idx('stok')], 10) || 0) : 5;
        const beratGram =
          idx('berat_gram') !== -1 ? Math.max(100, parseInt(cols[idx('berat_gram')], 10) || 1000) : 1000;
        const tagline = idx('tagline') !== -1 ? cols[idx('tagline')] || '' : '';

        const existing = Number.isFinite(rawId) ? products.find((p) => Number(p.id) === rawId) : null;
        if (existing) {
          const res = await updateProduct(existing.id, {
            nama,
            brand,
            collectionId: col?.id || existing.collectionId,
            harga,
            stok,
            beratGram,
            tagline
          });
          if (res?.success) updated += 1;
        } else {
          const res = await createProduct({
            nama,
            brand,
            collectionId: col?.id || 1,
            harga,
            stok,
            beratGram,
            tagline,
            gambar: ['/images/products/thinkpad-x1-carbon-front.jpg']
          });
          if (res?.success) created += 1;
        }
      }

      await loadData();
      recordAudit('Import Produk CSV', `${created} baru, ${updated} diperbarui`);
      showToast(`Impor CSV selesai: ${created} produk baru, ${updated} diperbarui.`);
    } catch {
      showToast('Gagal membaca file CSV produk.');
    }
  };

  const handleExportAuditCsv = () => {
    if (auditLogs.length === 0) {
      showToast('Belum ada data audit log untuk diexport.');
      return;
    }
    const header = ['ID Log', 'Waktu', 'Aksi', 'Target', 'Aktor', 'Peran', 'Lokasi / Host', 'Perangkat'];
    const rows = auditLogs.map((l) => [
      l.id,
      l.waktu,
      l.aksi,
      l.target || '-',
      l.aktor || '-',
      l.role || '-',
      l.lokasi || '-',
      l.perangkat || '-'
    ]);
    triggerCsvDownload(
      `audit-log-keamanan-techcare-${new Date().toISOString().slice(0, 10)}.csv`,
      header,
      rows
    );
    showToast(`Audit Log CSV (${rows.length} baris) berhasil diunduh.`);
  };

  const handleDownloadDbBackup = () => {
    const sqlVal = (v) => {
      if (v === null || v === undefined || v === '') return 'NULL';
      if (typeof v === 'number' && Number.isFinite(v)) return String(v);
      if (typeof v === 'boolean') return v ? '1' : '0';
      const escaped = String(v)
        .replace(/\\/g, '\\\\')
        .replace(/'/g, "\\'")
        .replace(/\r/g, '\\r')
        .replace(/\n/g, '\\n');
      return `'${escaped}'`;
    };

    const lines = [
      '-- =============================================',
      '-- TECHCARE MySQL Database Backup (.sql)',
      `-- Exported At: ${new Date().toISOString()}`,
      `-- Exported By: ${user?.email || 'techcare.store.id@gmail.com'}`,
      '-- Catatan: password_hash tidak disertakan demi keamanan.',
      '-- =============================================',
      '',
      'USE `techcare`;',
      ''
    ];

    collections.forEach((c) => {
      lines.push(
        `INSERT IGNORE INTO \`collections\` (\`id\`, \`name\`, \`slug\`) VALUES (${sqlVal(c.id)}, ${sqlVal(c.nama || c.name)}, ${sqlVal(c.slug)});`
      );
    });
    if (collections.length) lines.push('');

    products.forEach((p) => {
      lines.push(
        `INSERT IGNORE INTO \`products\` (\`id\`, \`name\`, \`slug\`, \`brand\`, \`price\`, \`stock\`, \`weight_gram\`, \`condition_grade\`) VALUES (${sqlVal(p.id)}, ${sqlVal(p.nama)}, ${sqlVal(p.slug)}, ${sqlVal(p.brand)}, ${sqlVal(Number(p.harga || 0))}, ${sqlVal(Number(p.stok || 0))}, ${sqlVal(Number(p.beratGram || 0))}, ${sqlVal(p.kondisi || '')});`
      );
    });
    if (products.length) lines.push('');

    usersList.forEach(({ passwordHash: _passwordHash, ...u }) => {
      const dbRole = u.role === 'admin' ? 'admin' : 'customer';
      lines.push(
        `INSERT IGNORE INTO \`users\` (\`id\`, \`name\`, \`email\`, \`role\`, \`phone\`) VALUES (${sqlVal(u.id)}, ${sqlVal(u.name)}, ${sqlVal(u.email)}, ${sqlVal(dbRole)}, ${sqlVal(u.phone || null)});`
      );
    });
    if (usersList.length) lines.push('');

    discounts.forEach((d) => {
      const dbType = d.tipe === 'persen' || d.tipe === 'percent' ? 'percent' : 'fixed';
      lines.push(
        `INSERT IGNORE INTO \`coupons\` (\`code\`, \`type\`, \`value\`, \`min_purchase\`, \`quota\`, \`used_count\`, \`is_active\`) VALUES (${sqlVal(d.kode)}, ${sqlVal(dbType)}, ${sqlVal(Number(d.nilai || 0))}, ${sqlVal(Number(d.minBelanja || 0))}, ${sqlVal(Number(d.kuota || 0))}, ${sqlVal(Number(d.terpakai || 0))}, ${sqlVal(d.aktif !== false)});`
      );
    });
    if (discounts.length) lines.push('');

    orders.forEach((o) => {
      lines.push(
        `INSERT IGNORE INTO \`orders\` (\`order_number\`, \`customer_name\`, \`customer_email\`, \`customer_phone\`, \`courier\`, \`tracking_number\`, \`subtotal\`, \`discount_amount\`, \`shipping_cost\`, \`unique_code\`, \`total_amount\`, \`payment_method\`, \`order_status\`) VALUES (${sqlVal(o.nomorPesanan)}, ${sqlVal(o.customer?.nama)}, ${sqlVal(o.customer?.email)}, ${sqlVal(o.customer?.whatsapp)}, ${sqlVal(o.kurir)}, ${sqlVal(o.resi || null)}, ${sqlVal(Number(o.subtotal || 0))}, ${sqlVal(Number(o.diskon || 0))}, ${sqlVal(Number(o.ongkir || 0))}, ${sqlVal(Number(o.uniqueCode || 0))}, ${sqlVal(Number(o.total || 0))}, ${sqlVal(o.metodeBayar)}, ${sqlVal(o.statusKey || 'pending')});`
      );
    });
    if (orders.length) lines.push('');

    serviceBookings.forEach((b) => {
      lines.push(
        `INSERT IGNORE INTO \`service_bookings\` (\`ticket\`, \`customer_name\`, \`phone\`, \`device_name\`, \`service_type\`, \`booking_date\`, \`time_slot\`, \`notes\`, \`status\`) VALUES (${sqlVal(b.ticket)}, ${sqlVal(b.name)}, ${sqlVal(b.phone)}, ${sqlVal(b.device)}, ${sqlVal(b.serviceType)}, ${sqlVal(b.date)}, ${sqlVal(b.slot)}, ${sqlVal(b.notes || null)}, ${sqlVal(b.status || 'Diterima')});`
      );
    });
    if (serviceBookings.length) lines.push('');

    auditLogs.forEach((l) => {
      lines.push(
        `INSERT IGNORE INTO \`audit_logs\` (\`actor_name\`, \`action\`, \`target\`) VALUES (${sqlVal(l.aktor)}, ${sqlVal(l.aksi)}, ${sqlVal(l.target)});`
      );
    });

    const blob = new Blob([lines.join('\n')], { type: 'application/sql;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.style.display = 'none';
    a.href = url;
    a.setAttribute('download', `techcare-db-backup-${new Date().toISOString().slice(0, 10)}.sql`);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    recordAudit('Unduh Backup DB (.sql)', `${orders.length} pesanan, ${products.length} produk`);
    showToast('Backup DB lengkap (.sql) berhasil diunduh.');
  };
  const [previewProofModal, setPreviewProofModal] = useState(null);

  const [showAddDiscountModal, setShowAddDiscountModal] = useState(false);
  const [kodeDiskon, setKodeDiskon] = useState('');
  const [namaDiskon, setNamaDiskon] = useState('');
  const [tipeDiskon, setTipeDiskon] = useState('persen');
  const [nilaiDiskon, setNilaiDiskon] = useState('');
  const [minBelanja, setMinBelanja] = useState('300000');
  const [kuotaDiskon, setKuotaDiskon] = useState('50');
  const [submittingDiscount, setSubmittingDiscount] = useState(false);

  const [showAddProductModal, setShowAddProductModal] = useState(false);
  const [newProdName, setNewProdName] = useState('');
  const [newProdBrand, setNewProdBrand] = useState('LENOVO');
  const [newProdKondisi, setNewProdKondisi] = useState('Grade A+ • Mulus 96%');
  const [newProdPrice, setNewProdPrice] = useState('');
  const [newProdOriginalPrice, setNewProdOriginalPrice] = useState('');
  const [newProdCategory, setNewProdCategory] = useState('Laptop Second');
  const [newProdStock, setNewProdStock] = useState('5');
  const [newProdWeight, setNewProdWeight] = useState('1800');
  const [newProdImagePreset, setNewProdImagePreset] = useState(IMAGE_PRESETS[0].value);
  const [newProdDeskripsi, setNewProdDeskripsi] = useState('');
  const [submittingProduct, setSubmittingProduct] = useState(false);

  const [editingProduct, setEditingProduct] = useState(null);
  const [editName, setEditName] = useState('');
  const [editBrand, setEditBrand] = useState('');
  const [editImage, setEditImage] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editKondisi, setEditKondisi] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editStock, setEditStock] = useState('');
  const [editWeight, setEditWeight] = useState('');
  const [editDeskripsi, setEditDeskripsi] = useState('');
  const [submittingEdit, setSubmittingEdit] = useState(false);

  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [catName, setCatName] = useState('');
  const [catTagline, setCatTagline] = useState('');
  const [catImage, setCatImage] = useState(IMAGE_PRESETS[0].value);
  const [submittingCat, setSubmittingCat] = useState(false);

  const [showAddUserModal, setShowAddUserModal] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPass, setNewUserPass] = useState('');
  const [newUserPhone, setNewUserPhone] = useState('');
  const [newUserRole, setNewUserRole] = useState('buyer');
  const [userFormError, setUserFormError] = useState('');

  const [trackingModalOrder, setTrackingModalOrder] = useState(null);
  const [trackStatusKey, setTrackStatusKey] = useState('processing');
  const [trackResi, setTrackResi] = useState('');
  const [trackLocation, setTrackLocation] = useState('');
  const [trackNote, setTrackNote] = useState('');
  const [submittingTrack, setSubmittingTrack] = useState(false);

  const showToast = (msg) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(''), 3800);
  };

  const loadData = async () => {
    setLoading(true);
    const [ordRes, prodRes, colRes, discRes, usrRes, srvList] = await Promise.all([
      getOrders(),
      getProducts(),
      getCollections(),
      getDiscounts(),
      getUsers(),
      fetchAdminBookingsApi()
    ]);
    if (ordRes.success) setOrders(ordRes.data);
    if (prodRes.success) setProducts(prodRes.data);
    if (colRes.success) setCollections(colRes.data);
    if (discRes.success) setDiscounts(discRes.data);
    if (usrRes.success) setUsersList(usrRes.data);
    if (Array.isArray(srvList)) setServiceBookings(srvList);
    if ((import.meta.env?.VITE_API_MODE || '').toLowerCase() === 'api') {
      const token = localStorage.getItem('techcare_auth_token_v4');
      if (token) {
        fetch(`${import.meta.env?.VITE_API_URL || '/api'}/admin/audit-logs`, {
          headers: { Authorization: `Bearer ${token}` }
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d?.success && Array.isArray(d.logs) && d.logs.length > 0) {
              setAuditLogs(d.logs);
            }
          })
          .catch(() => {});
      }
    }
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  // Escape key closes open modals cleanly
  useEffect(() => {
    const onEsc = (e) => {
      if (e.key !== 'Escape') return;
      setPreviewProofModal(null);
      setTrackingModalOrder(null);
      setShowAddProductModal(false);
      setEditingProduct(null);
      setShowCategoryModal(false);
      setShowAddDiscountModal(false);
      setShowAddUserModal(false);
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, []);

  // === Metrics & Chart Data (Omzet hanya menghitung pesanan lunas & tidak dibatalkan) ===
  const totalOmzet = useMemo(
    () =>
      orders
        .filter((o) => o.statusKey !== 'cancelled' && o.paymentStatus === 'paid')
        .reduce((acc, o) => acc + (Number(o.total) || 0), 0),
    [orders]
  );
  const awaitingCount = useMemo(
    () => orders.filter((o) => o.paymentStatus === 'awaiting_verification').length,
    [orders]
  );
  const lowStockProducts = useMemo(
    () => products.filter((p) => Number(p.stok) <= 5).sort((a, b) => Number(a.stok) - Number(b.stok)),
    [products]
  );
  const activeDiscountsCount = useMemo(() => discounts.filter((d) => d.aktif).length, [discounts]);

  // Grafik 1: Distribusi Status Pesanan (Apple palette)
  const orderStatusChart = useMemo(() => {
    const buckets = [
      { key: 'pending', label: 'Menunggu Bayar', color: 'bg-[#B64400]', count: 0 },
      { key: 'awaiting_verification', label: 'Verifikasi', color: 'bg-[#0071E3]', count: 0 },
      { key: 'paid', label: 'Dibayar', color: 'bg-[#0071E3]', count: 0 },
      { key: 'processing', label: 'Dikemas & QC', color: 'bg-[#424245]', count: 0 },
      { key: 'shipped', label: 'Dikirim', color: 'bg-[#1D1D1F]', count: 0 },
      { key: 'completed', label: 'Selesai', color: 'bg-[#1D7F3E]', count: 0 },
      { key: 'cancelled', label: 'Dibatalkan', color: 'bg-[#D70015]', count: 0 }
    ];
    orders.forEach((o) => {
      const target = buckets.find((b) => b.key === (o.statusKey || 'pending'));
      if (target) target.count += 1;
    });
    const maxCount = Math.max(1, ...buckets.map((b) => b.count));
    return buckets.map((b) => ({ ...b, pct: Math.round((b.count / maxCount) * 100) }));
  }, [orders]);

  // Grafik 2: Stok & Produk per Kategori
  const categoryStockChart = useMemo(() => {
    const rows = collections.map((c) => {
      const matching = products.filter((p) => p.koleksiSlug === c.slug);
      const totalStock = matching.reduce((sum, p) => sum + (Number(p.stok) || 0), 0);
      return { name: c.nama, count: matching.length, stock: totalStock };
    });
    const maxStock = Math.max(1, ...rows.map((r) => r.stock));
    return rows.map((r) => ({ ...r, pct: Math.round((r.stock / maxStock) * 100) }));
  }, [collections, products]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      const matchStatus =
        orderStatusFilter === 'all'
          ? true
          : orderStatusFilter === 'awaiting_verification'
          ? o.paymentStatus === 'awaiting_verification'
          : o.statusKey === orderStatusFilter;
      if (!matchStatus) return false;

      const q = orderSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        o.nomorPesanan.toLowerCase().includes(q) ||
        (o.customer?.nama || '').toLowerCase().includes(q) ||
        (o.customer?.email || '').toLowerCase().includes(q) ||
        (o.resi && o.resi.toLowerCase().includes(q))
      );
    });
  }, [orders, orderSearch, orderStatusFilter]);

  useEffect(() => {
    setOrdersPage(1);
  }, [orderSearch, orderStatusFilter]);

  const totalOrderPages = Math.max(1, Math.ceil(filteredOrders.length / ORDERS_PER_PAGE));
  const paginatedOrders = useMemo(() => {
    const start = (ordersPage - 1) * ORDERS_PER_PAGE;
    return filteredOrders.slice(start, start + ORDERS_PER_PAGE);
  }, [filteredOrders, ordersPage]);

  // === Action Handlers ===
  const handleCreateDiscount = async (e) => {
    e.preventDefault();
    if (!kodeDiskon.trim() || !nilaiDiskon) return;
    setSubmittingDiscount(true);
    if (editingDiscountId) {
      const updated = discounts.map((d) =>
        d.id === editingDiscountId
          ? {
              ...d,
              kode: kodeDiskon.toUpperCase().trim(),
              nama: namaDiskon || `Diskon ${kodeDiskon.toUpperCase()}`,
              tipe: tipeDiskon,
              nilai: Number(nilaiDiskon),
              minBelanja: Number(minBelanja) || 0,
              kuota: Number(kuotaDiskon) || 50
            }
          : d
      );
      setDiscounts(updated);
      try {
        localStorage.setItem('techcare_discounts_v4', JSON.stringify(updated));
      } catch {
        // ignore
      }
      setSubmittingDiscount(false);
      setShowAddDiscountModal(false);
      setEditingDiscountId(null);
      setKodeDiskon('');
      setNamaDiskon('');
      setNilaiDiskon('');
      recordAudit('Edit Kupon Promo', kodeDiskon.toUpperCase().trim());
      showToast(`Kupon "${kodeDiskon.toUpperCase().trim()}" berhasil diperbarui.`);
      return;
    }
    const res = await createDiscount({
      kode: kodeDiskon,
      nama: namaDiskon || `Diskon ${kodeDiskon.toUpperCase()}`,
      tipe: tipeDiskon,
      nilai: nilaiDiskon,
      minBelanja,
      kuota: kuotaDiskon
    });
    setSubmittingDiscount(false);
    if (res.success) {
      setShowAddDiscountModal(false);
      setKodeDiskon('');
      setNamaDiskon('');
      setNilaiDiskon('');
      showToast(`Kupon "${res.data.kode}" berhasil dibuat!`);
      loadData();
    } else {
      alert(res.error);
    }
  };

  const handleToggleDiscount = async (id) => {
    await toggleDiscountStatus(id);
    loadData();
  };

  const handleOpenEditDiscount = (d) => {
    setEditingDiscountId(d.id);
    setKodeDiskon(d.kode || '');
    setNamaDiskon(d.nama || '');
    setTipeDiskon(d.tipe || 'persen');
    setNilaiDiskon(String(d.nilai ?? ''));
    setMinBelanja(String(d.minBelanja ?? '0'));
    setKuotaDiskon(String(d.kuota ?? '50'));
    setShowAddDiscountModal(true);
  };

  const handleDeleteDiscount = (id, kode) => {
    if (!window.confirm(`Hapus kupon "${kode}"?`)) return;
    const updated = discounts.filter((d) => d.id !== id);
    setDiscounts(updated);
    try {
      localStorage.setItem('techcare_discounts_v4', JSON.stringify(updated));
    } catch {
      // ignore
    }
    recordAudit('Hapus Kupon Promo', kode);
    showToast(`Kupon "${kode}" berhasil dihapus.`);
  };

  const handleVerifyPayment = async (orderId, action) => {
    await verifyOrderPayment(orderId, action);
    recordAudit(action === 'approve' ? 'Setujui Pembayaran' : 'Tolak Pembayaran', orderId);
    showToast(
      action === 'approve'
        ? 'Pembayaran disetujui! Status pesanan kini DIBAYAR.'
        : 'Bukti pembayaran ditolak, pembeli diminta unggah ulang.'
    );
    loadData();
  };

  const handleOpenTrackingModal = (ord) => {
    setTrackingModalOrder(ord);
    const nextSuggested =
      ord.statusKey === 'pending' || ord.statusKey === 'awaiting_verification'
        ? 'paid'
        : ord.statusKey === 'paid'
        ? 'processing'
        : ord.statusKey === 'processing'
        ? 'shipped'
        : ord.statusKey || 'shipped';
    setTrackStatusKey(nextSuggested);
    setTrackResi(ord.resi || '');
    setTrackLocation('Workshop TECHCARE Jakarta');
    setTrackNote('');
  };

  const handleSaveTracking = async (e) => {
    e.preventDefault();
    if (!trackingModalOrder) return;
    setSubmittingTrack(true);
    await updateOrderStatus(
      trackingModalOrder.id,
      trackStatusKey,
      trackResi.trim() || null,
      trackNote.trim() || null,
      trackLocation.trim() || null
    );
    setSubmittingTrack(false);
    setTrackingModalOrder(null);
    showToast(`Status & tracking #${trackingModalOrder.nomorPesanan} diperbarui!`);
    loadData();
  };

  const handleCreateProduct = async (e) => {
    e.preventDefault();
    if (!newProdName.trim() || !newProdPrice) return;
    const priceNum = Number(newProdPrice);
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      alert('Harga produk harus lebih dari Rp 0.');
      return;
    }
    if (priceNum >= 10000000) {
      alert('Sesuai kebijakan TECHCARE, harga produk second harus di bawah Rp 10.000.000.');
      return;
    }
    if (newProdOriginalPrice && Number(newProdOriginalPrice) <= priceNum) {
      alert('Harga coret harus lebih besar dari harga jual.');
      return;
    }
    setSubmittingProduct(true);
    const res = await createProduct({
      nama: newProdName.trim(),
      brand: newProdBrand,
      kondisi: newProdKondisi,
      tagline: `${newProdBrand} SECOND • ${newProdKondisi.toUpperCase()}`,
      harga: newProdPrice,
      hargaCoret: newProdOriginalPrice ? Number(newProdOriginalPrice) : null,
      koleksi: newProdCategory,
      stok: newProdStock,
      beratGram: newProdWeight,
      gambar: newProdImagePreset,
      deskripsi: newProdDeskripsi.trim()
    });
    setSubmittingProduct(false);
    if (res.success) {
      setShowAddProductModal(false);
      setNewProdName('');
      setNewProdPrice('');
      setNewProdOriginalPrice('');
      setNewProdDeskripsi('');
      showToast(`Produk "${res.data.nama}" berhasil ditambahkan!`);
      loadData();
    } else {
      alert(res.error);
    }
  };

  const openEditProduct = (p) => {
    setEditingProduct(p);
    setEditName(p.nama || '');
    setEditBrand(p.brand || '');
    setEditImage((p.gambar && p.gambar[0]) || '');
    setEditCategory(p.koleksi || collections[0]?.nama || 'Laptop Second');
    setEditKondisi(p.kondisi || 'Grade A • Mulus 95%');
    setEditPrice(String(p.harga || ''));
    setEditStock(String(p.stok ?? 0));
    setEditWeight(String(p.beratGram || 1000));
    setEditDeskripsi(p.deskripsi || '');
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingProduct) return;
    const priceNum = Number(editPrice);
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      alert('Harga produk harus lebih dari Rp 0.');
      return;
    }
    if (priceNum >= 10000000) {
      alert('Harga produk second harus di bawah Rp 10.000.000.');
      return;
    }
    setSubmittingEdit(true);
    await updateProduct(editingProduct.id, {
      nama: editName,
      brand: editBrand,
      koleksi: editCategory,
      kondisi: editKondisi,
      harga: editPrice,
      stok: editStock,
      beratGram: editWeight,
      deskripsi: editDeskripsi,
      ...(editImage ? { gambar: [editImage, ...((editingProduct.gambar || []).slice(1))] } : {})
    });
    recordAudit('Edit Produk', editName);
    setSubmittingEdit(false);
    setEditingProduct(null);
    showToast(`Produk "${editName}" berhasil diperbarui!`);
    loadData();
  };

  const handleDeleteProduct = async (id, nama) => {
    if (window.confirm(`Hapus produk "${nama}" dari katalog?`)) {
      await deleteProduct(id);
      recordAudit('Hapus Produk', nama);
      showToast(`Produk "${nama}" dihapus.`);
      loadData();
    }
  };

  const openAddCategory = () => {
    setEditingCategory(null);
    setCatName('');
    setCatTagline('');
    setCatImage(IMAGE_PRESETS[0].value);
    setShowCategoryModal(true);
  };

  const openEditCategory = (col) => {
    setEditingCategory(col);
    setCatName(col.nama || '');
    setCatTagline(col.tagline || '');
    setCatImage(col.gambar || IMAGE_PRESETS[0].value);
    setShowCategoryModal(true);
  };

  const handleSaveCategory = async (e) => {
    e.preventDefault();
    if (!catName.trim()) return;
    setSubmittingCat(true);
    const res = editingCategory
      ? await updateCollection(editingCategory.id, { nama: catName, tagline: catTagline, gambar: catImage })
      : await createCollection({ nama: catName, tagline: catTagline, gambar: catImage });
    setSubmittingCat(false);
    if (res.success) {
      setShowCategoryModal(false);
      showToast(editingCategory ? 'Kategori diperbarui!' : 'Kategori baru ditambahkan!');
      loadData();
    } else {
      alert(res.error);
    }
  };

  const handleDeleteCategory = async (col) => {
    if (window.confirm(`Hapus kategori "${col.nama}"?`)) {
      await deleteCollection(col.id);
      showToast(`Kategori "${col.nama}" dihapus.`);
      loadData();
    }
  };

  const handleChangeUserRole = async (usr) => {
    const targetRole = usr.role === 'admin' ? 'buyer' : 'admin';
    if (!window.confirm(`Ubah role "${usr.name}" menjadi ${targetRole.toUpperCase()}?`)) return;
    const res = await updateUserRole(usr.id, targetRole);
    if (res.success) {
      showToast(`Role ${usr.name} diubah menjadi ${targetRole.toUpperCase()}.`);
      loadData();
    } else {
      alert(res.error);
    }
  };

  const handleToggleUserActive = async (usr) => {
    const res = await toggleUserActive(usr.id);
    if (res.success) {
      showToast(`Status akun ${usr.name} diperbarui.`);
      loadData();
    } else {
      alert(res.error);
    }
  };

  const handleDeleteUser = async (usr) => {
    if (!window.confirm(`Hapus akun "${usr.name}" (${usr.email}) secara permanen?`)) return;
    const res = await deleteUserByAdmin(usr.id);
    if (res.success) {
      recordAudit('Hapus Pengguna', `${usr.name} (${usr.email})`);
      showToast(`Akun ${usr.name} berhasil dihapus.`);
      loadData();
    } else {
      alert(res.error || 'Gagal menghapus pengguna.');
    }
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setUserFormError('');
    const res = await createUserByAdmin({
      name: newUserName,
      email: newUserEmail,
      password: newUserPass,
      phone: newUserPhone,
      role: newUserRole
    });
    if (res.success) {
      setShowAddUserModal(false);
      setNewUserName('');
      setNewUserEmail('');
      setNewUserPass('');
      setNewUserPhone('');
      setNewUserRole('buyer');
      showToast(`Pengguna "${res.data.name}" berhasil ditambahkan!`);
      loadData();
    } else {
      setUserFormError(res.error);
    }
  };

  const getAppleStatusDot = (statusKey) => {
    switch (statusKey) {
      case 'completed':
        return { dot: 'bg-[#1D7F3E]', text: 'text-[#1D7F3E]' };
      case 'shipped':
      case 'processing':
      case 'paid':
        return { dot: 'bg-[#0071E3]', text: 'text-[#0071E3]' };
      case 'cancelled':
        return { dot: 'bg-[#D70015]', text: 'text-[#D70015]' };
      default:
        return { dot: 'bg-[#B64400]', text: 'text-[#B64400]' };
    }
  };

  useEffect(() => {
    if (showAddProductModal || editingProduct) {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    }
  }, [showAddProductModal, editingProduct]);

  const totalInventoryUnits = products.reduce((s, p) => s + (Number(p.stok) || 0), 0);
  const activeStatusSegments = orderStatusChart.filter((r) => r.count > 0);
  const totalStatusCount = Math.max(1, orders.length);

  return (
    <div className="bg-[#F5F5F7] text-[#1D1D1F] min-h-screen">
      {!showAddProductModal && !editingProduct && (
      <div className="max-w-[1120px] mx-auto px-4 sm:px-6 py-7 sm:py-10 pb-16 space-y-6">
        {/* 1. Compact App Store Connect Header */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-[28px] sm:text-[34px] font-semibold tracking-[-0.03em] leading-tight text-[#1D1D1F]">
              Admin
            </h1>
            <p className="text-[13px] text-[#6E6E73] mt-0.5">
              TechCare · {user?.name || 'Administrator'}
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={loadData}
              className="h-[38px] w-[38px] rounded-[980px] bg-white hover:bg-[#EFEFF2] text-[#1D1D1F] shadow-[0_1px_2px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.06] inline-flex items-center justify-center transition-colors cursor-pointer"
              title="Muat ulang data"
              aria-label="Refresh Data"
            >
              <RefreshCw size={15} strokeWidth={1.8} />
            </button>
            <button
              type="button"
              onClick={handleDownloadDbBackup}
              className="inline-flex items-center gap-1.5 h-[36px] px-3 rounded-[980px] bg-white ring-1 ring-black/[0.06] text-[12px] font-medium text-[#0071E3] hover:bg-[#F5F5F7] transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              title="Unduh snapshot lengkap database beserta gambar & audit log (.json)"
            >
              <Download size={13} strokeWidth={1.8} />
              <span>Backup DB</span>
            </button>
            <button
              type="button"
              onClick={onBackToShop}
              className="h-[36px] px-3.5 rounded-[980px] bg-white hover:bg-[#EFEFF2] text-[#1D1D1F] shadow-[0_1px_2px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.06] text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
            >
              <ArrowLeft size={14} strokeWidth={1.8} />
              <span>Lihat Toko</span>
            </button>
            <button
              type="button"
              onClick={logout}
              className="h-[36px] px-3.5 rounded-[980px] bg-white hover:bg-[#D70015] text-[#D70015] hover:text-white shadow-[0_1px_2px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.06] text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              title="Keluar"
              aria-label="Keluar Admin"
            >
              <LogOut size={14} strokeWidth={1.8} />
              <span>Keluar</span>
            </button>
          </div>
        </header>

        {/* Feedback Toast */}
        <AnimatePresence>
          {feedback && (
            <div className="fixed top-20 inset-x-0 z-50 flex justify-center px-4 pointer-events-none">
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="pointer-events-auto w-full max-w-md bg-white/80 backdrop-blur-2xl backdrop-saturate-150 text-[#1D1D1F] px-5 py-3.5 rounded-[18px] text-[13px] font-medium shadow-[0_12px_36px_rgba(0,0,0,0.12)] ring-1 ring-black/[0.08] flex items-center gap-2.5"
              >
                <ShieldCheck size={16} className="text-[#1A7F37] shrink-0" />
                <span>{feedback}</span>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* 2. Single Unified 4-Metric Hairline Strip (App Store Connect style — zero scattered AI icon boxes) */}
        <section className="bg-white rounded-[20px] shadow-[0_1px_3px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.05] grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#E5E5EA] overflow-hidden">
          <div className="p-5 sm:p-6 space-y-1">
            <span className="text-[12px] font-medium text-[#6E6E73] block">Omzet Lunas</span>
            <p className="text-[20px] sm:text-[24px] font-semibold tracking-[-0.02em] text-[#1D1D1F] truncate tabular-nums">
              {formatIDR(totalOmzet)}
            </p>
            <span className="text-[12px] text-[#86868B] block">{orders.length} pesanan masuk</span>
          </div>

          <button
            type="button"
            onClick={() => {
              setActiveTab('orders');
              setOrderStatusFilter('awaiting_verification');
            }}
            className="text-left p-5 sm:p-6 space-y-1 hover:bg-[#FAFAFC] transition-colors cursor-pointer border-l border-[#E5E5EA] lg:border-l-0"
          >
            <span className="text-[12px] font-medium text-[#6E6E73] block">Perlu Verifikasi</span>
            <p className="text-[20px] sm:text-[24px] font-semibold tracking-[-0.02em] text-[#0071E3] tabular-nums">
              {awaitingCount}
            </p>
            <span className="text-[12px] text-[#0071E3] block">Periksa bukti ›</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('products')}
            className="text-left p-5 sm:p-6 space-y-1 hover:bg-[#FAFAFC] transition-colors cursor-pointer"
          >
            <span className="text-[12px] font-medium text-[#6E6E73] block">Stok Menipis</span>
            <p
              className={`text-[20px] sm:text-[24px] font-semibold tracking-[-0.02em] tabular-nums ${
                lowStockProducts.length > 0 ? 'text-[#D70015]' : 'text-[#1D7F3E]'
              }`}
            >
              {lowStockProducts.length}
            </p>
            <span className="text-[12px] text-[#86868B] block">≤ 5 unit tersisa</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('users')}
            className="text-left p-5 sm:p-6 space-y-1 hover:bg-[#FAFAFC] transition-colors cursor-pointer border-l border-[#E5E5EA] lg:border-l-0"
          >
            <span className="text-[12px] font-medium text-[#6E6E73] block">Inventaris &amp; Akun</span>
            <p className="text-[20px] sm:text-[24px] font-semibold tracking-[-0.02em] text-[#1D1D1F] tabular-nums">
              {products.length} produk
            </p>
            <span className="text-[12px] text-[#86868B] block">
              {totalInventoryUnits} unit stok · {usersList.length} akun · {activeDiscountsCount} promo
            </span>
          </button>
        </section>

        {/* 3. Compact Insights Row: macOS Storage-Style Order Bar + Compact Low-Stock Action List */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left: macOS Storage-Style Single Stacked Distribution Bar */}
          <div className="lg:col-span-7 bg-white rounded-[20px] p-5 sm:p-6 shadow-[0_1px_3px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.05] flex flex-col justify-between gap-4">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-[15px] font-semibold text-[#1D1D1F]">Status Pesanan &amp; Stok</h2>
              <span className="text-[12px] text-[#86868B] tabular-nums">{orders.length} transaksi</span>
            </div>

            <div className="space-y-2.5">
              <div className="h-[10px] w-full bg-[#F5F5F7] rounded-full overflow-hidden flex gap-[2px]">
                {activeStatusSegments.map((seg) => (
                  <div
                    key={seg.key}
                    className={`h-full first:rounded-l-full last:rounded-r-full ${seg.color}`}
                    style={{ width: `${Math.max(6, Math.round((seg.count / totalStatusCount) * 100))}%` }}
                    title={`${seg.label}: ${seg.count}`}
                  />
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[#6E6E73]">
                {activeStatusSegments.map((seg) => (
                  <span key={seg.key} className="inline-flex items-center gap-1.5 tabular-nums">
                    <span className={`w-2 h-2 rounded-full ${seg.color}`} />
                    <span>{seg.label}</span>
                    <strong className="text-[#1D1D1F] font-semibold">{seg.count}</strong>
                  </span>
                ))}
              </div>
            </div>

            {/* Compact Inventory Breakdown Row */}
            <div className="pt-3.5 border-t border-[#E5E5EA] flex flex-wrap gap-x-5 gap-y-1.5 text-[12px]">
              {categoryStockChart.map((cat) => (
                <span key={cat.name} className="text-[#6E6E73] tabular-nums">
                  {cat.name}: <strong className="text-[#1D1D1F] font-medium">{cat.stock}</strong>
                </span>
              ))}
            </div>
          </div>

          {/* Right: Compact Low-Stock Attention List */}
          <div className="lg:col-span-5 bg-white rounded-[20px] p-5 sm:p-6 shadow-[0_1px_3px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.05] space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-[15px] font-semibold text-[#1D1D1F]">Perlu Restok</h2>
              <span className="text-[12px] text-[#86868B]">{lowStockProducts.length} produk</span>
            </div>

            {lowStockProducts.length === 0 ? (
              <p className="text-[13px] text-[#6E6E73] py-4">Semua stok produk dalam kondisi aman.</p>
            ) : (
              <div className="divide-y divide-[#E5E5EA]">
                {lowStockProducts.slice(0, 4).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => openEditProduct(p)}
                    className="w-full py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-left group cursor-pointer"
                  >
                    <span className="text-[13px] text-[#1D1D1F] group-hover:text-[#0071E3] truncate transition-colors">
                      {p.nama}
                    </span>
                    <span
                      className={`text-[12px] font-semibold shrink-0 tabular-nums ${
                        Number(p.stok) === 0 ? 'text-[#D70015]' : 'text-[#B64400]'
                      }`}
                    >
                      Sisa {p.stok} ›
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* 4. macOS Segmented Navigation Control */}
        <div className="w-full sm:w-fit overflow-x-auto no-scrollbar rounded-[14px] bg-[#E8E8ED]/80 p-1">
          <div className="inline-flex items-center gap-1 min-w-max">
            {[
              { key: 'orders', label: `Pesanan (${orders.length})` },
              { key: 'products', label: `Produk (${products.length})` },
              { key: 'categories', label: `Kategori (${collections.length})` },
              { key: 'discounts', label: `Kupon (${discounts.length})` },
              { key: 'users', label: `Pengguna (${usersList.length})` },
              { key: 'audit', label: `Audit Log (${auditLogs.length})` },
              { key: 'services', label: `Servis (${serviceBookings.length})` }
            ].map((tab) => {
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`h-[36px] px-4 rounded-[10px] text-[13px] whitespace-nowrap transition-all cursor-pointer ${
                    isActive
                      ? 'bg-white text-[#1D1D1F] font-semibold shadow-[0_1px_3px_rgba(0,0,0,0.08)]'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F] font-medium'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 5. Unified White Workspace Card */}
        {/* TAB 1: ORDERS */}
        {activeTab === 'orders' && (
          <section className="bg-white rounded-[22px] p-5 sm:p-7 shadow-[0_1px_3px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.05] space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 pb-4 border-b border-[#E5E5EA]">
              <div>
                <h2 className="text-[19px] font-semibold tracking-[-0.015em] text-[#1D1D1F]">
                  Pesanan &amp; Verifikasi
                </h2>
                <p className="text-[13px] text-[#6E6E73] mt-0.5">
                  Setujui bukti pembayaran dan perbarui status resi pengiriman.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8E8E93] pointer-events-none" />
                  <input
                    type="text"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Cari invoice, nama, resi..."
                    className="h-[38px] w-full sm:w-56 pl-9 pr-8 rounded-[10px] bg-[#767680]/[0.12] text-[14px] text-[#1D1D1F] placeholder:text-[#8E8E93] focus:outline-none focus-visible:ring-0 focus-visible:ring-offset-0 focus:bg-[#767680]/[0.16] transition-colors"
                  />
                  {orderSearch && (
                    <button
                      type="button"
                      onClick={() => setOrderSearch('')}
                      aria-label="Hapus pencarian"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 w-[18px] h-[18px] rounded-full bg-[#8E8E93] hover:bg-[#6E6E73] text-white flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <X size={11} strokeWidth={2.5} />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleExportOrdersExcel}
                  className="inline-flex items-center justify-center gap-1.5 h-[38px] px-3.5 rounded-[10px] bg-[#1D1D1F] hover:bg-[#333336] text-white text-[13px] font-medium transition-colors cursor-pointer shrink-0"
                >
                  <Download size={14} strokeWidth={1.8} />
                  <span>Excel</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportOrdersCsv}
                  className="inline-flex items-center justify-center gap-1.5 h-[38px] px-3.5 rounded-[10px] bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[#1D1D1F] text-[13px] font-medium transition-colors cursor-pointer shrink-0"
                >
                  <Download size={14} strokeWidth={1.8} />
                  <span>CSV</span>
                </button>
              </div>
            </div>

            {/* AppleSelect Status Filter */}
            <div className="w-full sm:w-56">
              <AppleSelect
                value={orderStatusFilter}
                onChange={setOrderStatusFilter}
                options={[
                  { value: 'all', label: 'Semua Status' },
                  { value: 'pending', label: 'Menunggu Bayar' },
                  { value: 'awaiting_verification', label: 'Perlu Verifikasi Bukti' },
                  { value: 'paid', label: 'Dibayar' },
                  { value: 'processing', label: 'Dikemas & QC' },
                  { value: 'shipped', label: 'Dikirim' },
                  { value: 'completed', label: 'Selesai' },
                  { value: 'cancelled', label: 'Dibatalkan' }
                ]}
              />
            </div>

            {loading ? (
              <p className="text-[14px] text-[#6E6E73] py-10 text-center">Memuat pesanan...</p>
            ) : filteredOrders.length === 0 ? (
              <p className="text-[14px] text-[#6E6E73] py-10 text-center">
                Tidak ada pesanan yang cocok dengan filter saat ini.
              </p>
            ) : (
              <>
              <div className="divide-y divide-[#E5E5EA]">
                {paginatedOrders.map((ord) => {
                  const badge = getStatusBadge(ord.statusKey || ord.paymentStatus);
                  const stStyle = getAppleStatusDot(ord.statusKey || ord.paymentStatus);
                  const isAwaiting = ord.paymentStatus === 'awaiting_verification';
                  return (
                    <div key={ord.id} className="py-5 first:pt-2 last:pb-2 space-y-3.5">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2.5 flex-wrap">
                            <span className="text-[15px] font-semibold text-[#1D1D1F] tabular-nums tracking-[-0.01em]">
                              #{ord.nomorPesanan}
                            </span>
                            <span className={`inline-flex items-center gap-1.5 text-[12px] font-semibold ${stStyle.text}`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${stStyle.dot}`} />
                              <span>{ord.status || badge.label}</span>
                            </span>
                          </div>
                          <p className="text-[12px] text-[#86868B]">{formatDate(ord.tanggal)}</p>
                        </div>

                        <div className="text-left sm:text-right shrink-0">
                          <p className="text-[17px] font-semibold text-[#1D1D1F] tabular-nums tracking-[-0.01em]">
                            {formatIDR(ord.total)}
                          </p>
                          <p className="text-[12px] text-[#6E6E73]">
                            {ord.metodeBayar || 'Transfer Bank'}
                            {ord.uniqueCode > 0 ? ` · Kode +${ord.uniqueCode}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="bg-[#F5F5F7] rounded-[16px] p-3.5 sm:p-4 grid grid-cols-1 md:grid-cols-3 gap-3 text-[13px]">
                        <div className="min-w-0">
                          <span className="text-[11px] font-medium text-[#86868B] block mb-0.5">Pembeli</span>
                          <p className="font-medium text-[#1D1D1F] break-words">
                            {ord.customer?.nama}
                            {ord.customer?.kota ? (
                              <span className="text-[#6E6E73] font-normal"> · {ord.customer.kota}</span>
                            ) : null}
                          </p>
                        </div>
                        <div className="min-w-0">
                          <span className="text-[11px] font-medium text-[#86868B] block mb-0.5">Perangkat</span>
                          <div className="space-y-0.5">
                            {(ord.items || []).map((it, idx) => (
                              <p key={idx} className="text-[#1D1D1F] break-words">
                                {it.nama} <span className="text-[#6E6E73]">× {it.jumlah}</span>
                              </p>
                            ))}
                          </div>
                        </div>
                        <div className="min-w-0">
                          <span className="text-[11px] font-medium text-[#86868B] block mb-0.5">Pengiriman</span>
                          <p className="text-[#1D1D1F] break-words">{ord.kurir || 'JNE Reguler'}</p>
                          <p className="text-[12px] text-[#6E6E73] tabular-nums mt-0.5 break-all">
                            {ord.resi ? `Resi: ${ord.resi}` : 'Resi belum diinput'}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="text-[12px] text-[#6E6E73]">
                          {ord.paymentProofUrl ? (
                            isAwaiting ? (
                              <span className="text-[#B25000] font-medium">
                                Bukti pembayaran menunggu verifikasi admin
                              </span>
                            ) : (
                              <span>Bukti pembayaran terlampir</span>
                            )
                          ) : (
                            <span>Belum ada bukti pembayaran</span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => onViewOrder?.(ord.nomorPesanan)}
                          className={`w-full sm:w-auto h-[42px] sm:h-[36px] px-5 rounded-[980px] text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
                            isAwaiting
                              ? 'bg-[#0071E3] hover:bg-[#0077ED] text-white'
                              : 'bg-white hover:bg-[#F5F5F7] text-[#1D1D1F] ring-1 ring-black/[0.08]'
                          }`}
                        >
                          <Eye size={14} />
                          <span>{isAwaiting ? 'Periksa & Verifikasi' : 'Lihat Detail'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
              {filteredOrders.length > ORDERS_PER_PAGE && (
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-[#E5E5EA]">
                  <span className="text-[12px] text-[#6E6E73] tabular-nums">
                    Menampilkan {(ordersPage - 1) * ORDERS_PER_PAGE + 1}–
                    {Math.min(ordersPage * ORDERS_PER_PAGE, filteredOrders.length)} dari {filteredOrders.length} pesanan
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={ordersPage <= 1}
                      onClick={() => setOrdersPage((p) => Math.max(1, p - 1))}
                      className="h-[34px] px-3.5 rounded-[980px] bg-[#F5F5F7] hover:bg-[#E8E8ED] disabled:opacity-40 text-[12px] font-medium text-[#1D1D1F] cursor-pointer disabled:cursor-not-allowed"
                    >
                      Sebelumnya
                    </button>
                    <span className="text-[12px] font-medium text-[#1D1D1F] tabular-nums px-1.5">
                      {ordersPage} / {totalOrderPages}
                    </span>
                    <button
                      type="button"
                      disabled={ordersPage >= totalOrderPages}
                      onClick={() => setOrdersPage((p) => Math.min(totalOrderPages, p + 1))}
                      className="h-[34px] px-3.5 rounded-[980px] bg-[#F5F5F7] hover:bg-[#E8E8ED] disabled:opacity-40 text-[12px] font-medium text-[#1D1D1F] cursor-pointer disabled:cursor-not-allowed"
                    >
                      Berikutnya
                    </button>
                  </div>
                </div>
              )}
              </>
            )}
          </section>
        )}

        {/* TAB 2: PRODUCTS */}
        {activeTab === 'products' && (
          <section className="bg-white rounded-[22px] p-5 sm:p-7 shadow-[0_1px_3px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.05] space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E5E5EA]">
              <div>
                <h2 className="text-[19px] font-semibold tracking-[-0.015em] text-[#1D1D1F]">
                  Inventaris Perangkat
                </h2>
                <p className="text-[13px] text-[#6E6E73] mt-0.5">
                  Tambah, ubah harga dan stok, atau hapus produk katalog.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={handleExportProductsCsv}
                  className="h-[38px] px-3.5 rounded-[980px] bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[#1D1D1F] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Download size={14} />
                  <span>Template CSV</span>
                </button>
                <label className="h-[38px] px-3.5 rounded-[980px] bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[#1D1D1F] text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer">
                  <Upload size={14} />
                  <span>Impor CSV</span>
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleImportProductsCsv}
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setShowAddProductModal(true)}
                  className="h-[38px] px-4 rounded-[980px] bg-[#0071E3] hover:bg-[#0077ED] text-white text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Plus size={15} />
                  <span>Tambah Produk</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto -mx-5 px-5 sm:mx-0 sm:px-0">
              {/* Mobile Apple Card List */}
              <div className="md:hidden divide-y divide-[#E5E5EA]">
                {products.map((p) => (
                  <div key={p.id} className="py-3.5 flex items-start gap-3">
                    <div className="w-14 h-14 rounded-[14px] bg-[#F5F5F7] p-1.5 flex items-center justify-center shrink-0">
                      <img
                        src={p.gambar?.[0]}
                        alt={p.nama}
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-[14px] text-[#1D1D1F] leading-snug line-clamp-1">{p.nama}</p>
                      <p className="text-[12px] text-[#6E6E73] mt-0.5 truncate">
                        {p.koleksi} · {formatWeight(p.beratGram || 1000)}
                      </p>
                      <div className="flex items-center justify-between gap-2 mt-2">
                        <div className="flex items-center gap-2.5">
                          <span className="font-semibold text-[14px] text-[#1D1D1F] tabular-nums">
                            {formatIDR(p.harga)}
                          </span>
                          <span
                            className={`text-[12px] font-semibold px-2.5 py-0.5 rounded-full tabular-nums ${
                              Number(p.stok) === 0
                                ? 'bg-[#FF3B30]/15 text-[#D70015]'
                                : Number(p.stok) <= 5
                                ? 'bg-[#FF9500]/15 text-[#B25000]'
                                : 'bg-[#34C759]/15 text-[#1A7F37]'
                            }`}
                          >
                            {p.stok} unit
                          </span>
                        </div>
                        <div className="inline-flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditProduct(p)}
                            className="w-8 h-8 rounded-full bg-[#F5F5F7] text-[#424245] hover:text-[#1D1D1F] inline-flex items-center justify-center"
                            aria-label={`Edit ${p.nama}`}
                          >
                            <Edit3 size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteProduct(p.id, p.nama)}
                            className="w-8 h-8 rounded-full bg-[#F5F5F7] text-[#86868B] hover:text-[#D70015] inline-flex items-center justify-center"
                            aria-label={`Hapus ${p.nama}`}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-[13px] min-w-[680px]">
                <thead>
                  <tr className="border-b border-[#E5E5EA] text-[#86868B] text-[12px]">
                    <th className="py-2.5 pr-4 font-medium">Produk</th>
                    <th className="py-2.5 px-3 font-medium">Kategori</th>
                    <th className="py-2.5 px-3 font-medium">Berat</th>
                    <th className="py-2.5 px-3 font-medium">Harga</th>
                    <th className="py-2.5 px-3 font-medium">Stok</th>
                    <th className="py-2.5 pl-3 text-right font-medium">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E5EA]">
                  {products.map((p) => (
                    <tr key={p.id} className="hover:bg-[#FAFAFC] transition-colors">
                      <td className="py-3.5 pr-3">
                        <div className="flex items-center gap-3">
                          <div className="w-11 h-11 rounded-[12px] bg-[#F5F5F7] p-1.5 flex items-center justify-center shrink-0">
                            <img
                              src={p.gambar?.[0]}
                              alt={p.nama}
                              className="max-h-full max-w-full object-contain"
                            />
                          </div>
                          <div>
                            <p className="font-semibold text-[#1D1D1F]">{p.nama}</p>
                            <p className="text-[12px] text-[#6E6E73]">
                              {p.brand} · {p.kondisi || 'Grade A'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-[#424245]">{p.koleksi}</td>
                      <td className="py-3.5 px-3 text-[#6E6E73] tabular-nums whitespace-nowrap">{formatWeight(p.beratGram || 1000)}</td>
                      <td className="py-3.5 px-3 font-semibold text-[#1D1D1F] tabular-nums whitespace-nowrap">
                        {formatIDR(p.harga)}
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <span
                          className={`text-[13px] font-medium tabular-nums ${
                            Number(p.stok) === 0
                              ? 'text-[#D70015]'
                              : Number(p.stok) <= 5
                              ? 'text-[#B64400]'
                              : 'text-[#1D7F3E]'
                          }`}
                        >
                          {p.stok} unit
                        </span>
                      </td>
                      <td className="py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditProduct(p)}
                            className="w-9 h-9 rounded-full hover:bg-[#F5F5F7] text-[#424245] hover:text-[#1D1D1F] inline-flex items-center justify-center transition-colors cursor-pointer"
                            title="Edit Produk"
                            aria-label={`Edit ${p.nama}`}
                          >
                            <Edit3 size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteProduct(p.id, p.nama)}
                            className="w-9 h-9 rounded-full hover:bg-[#F5F5F7] text-[#86868B] hover:text-[#D70015] inline-flex items-center justify-center transition-colors cursor-pointer"
                            title="Hapus Produk"
                            aria-label={`Hapus ${p.nama}`}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </div>
          </section>
        )}

        {/* TAB 3: CATEGORIES */}
        {activeTab === 'categories' && (
          <section className="bg-white rounded-[22px] p-5 sm:p-7 shadow-[0_1px_3px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.05] space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E5E5EA]">
              <div>
                <h2 className="text-[19px] font-semibold tracking-[-0.015em] text-[#1D1D1F]">
                  Kategori Produk
                </h2>
                <p className="text-[13px] text-[#6E6E73] mt-0.5">
                  Kelola kategori yang tampil di beranda dan filter katalog.
                </p>
              </div>
              <button
                type="button"
                onClick={openAddCategory}
                className="h-[38px] px-4 rounded-[980px] bg-[#0071E3] hover:bg-[#0077ED] text-white text-[13px] font-medium inline-flex items-center gap-1.5 self-start sm:self-auto transition-colors cursor-pointer"
              >
                <Plus size={15} />
                <span>Tambah Kategori</span>
              </button>
            </div>

            <div className="divide-y divide-[#E5E5EA]">
              {collections.map((col) => {
                const count = products.filter((p) => p.koleksiSlug === col.slug).length;
                return (
                  <div key={col.id} className="py-4 first:pt-1 last:pb-1 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-12 h-12 rounded-[14px] bg-[#F5F5F7] p-2 flex items-center justify-center shrink-0">
                        <img
                          src={col.gambar}
                          alt={col.nama}
                          className="max-h-full max-w-full object-contain"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[15px] font-semibold text-[#1D1D1F] truncate">{col.nama}</p>
                        <p className="text-[12px] text-[#6E6E73] truncate">
                          {count} produk
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditCategory(col)}
                        className="w-9 h-9 rounded-full hover:bg-[#F5F5F7] text-[#424245] hover:text-[#1D1D1F] flex items-center justify-center transition-colors cursor-pointer"
                        title="Edit Kategori"
                      >
                        <Edit3 size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCategory(col)}
                        className="w-9 h-9 rounded-full hover:bg-[#F5F5F7] text-[#86868B] hover:text-[#D70015] flex items-center justify-center transition-colors cursor-pointer"
                        title="Hapus Kategori"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* TAB 4: DISCOUNTS */}
        {activeTab === 'discounts' && (
          <section className="bg-white rounded-[22px] p-5 sm:p-7 shadow-[0_1px_3px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.05] space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E5E5EA]">
              <div>
                <h2 className="text-[19px] font-semibold tracking-[-0.015em] text-[#1D1D1F]">
                  Kupon &amp; Voucher Promo
                </h2>
                <p className="text-[13px] text-[#6E6E73] mt-0.5">
                  Atur kode potongan harga untuk seluruh kategori toko.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddDiscountModal(true)}
                className="h-[38px] px-4 rounded-[980px] bg-[#0071E3] hover:bg-[#0077ED] text-white text-[13px] font-medium inline-flex items-center gap-1.5 self-start sm:self-auto transition-colors cursor-pointer"
              >
                <Plus size={15} />
                <span>Buat Kupon</span>
              </button>
            </div>

            {/* Mobile Apple Cards: Kupon */}
            <div className="md:hidden divide-y divide-[#E5E5EA]">
              {discounts.map((d) => (
                <div key={d.id} className="py-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[14px] text-[#1D1D1F]">{d.kode}</span>
                    <span className={`text-[12px] font-semibold px-2.5 py-0.5 rounded-full ${d.aktif ? 'bg-[#34C759]/15 text-[#1A7F37]' : 'bg-[#8E8E93]/15 text-[#6E6E73]'}`}>
                      {d.aktif ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </div>
                  <p className="text-[13px] text-[#424245]">{d.nama}</p>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="text-[12px] text-[#6E6E73] tabular-nums">
                      Potongan <span className="font-semibold text-[#1D1D1F]">{d.tipe === 'persen' ? `${d.nilai}%` : formatIDR(d.nilai)}</span> · Min. {formatIDR(d.minBelanja)}
                    </div>
                    <div className="inline-flex items-center gap-3 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenEditDiscount(d)}
                        className="text-[13px] font-medium text-[#1D1D1F]"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleDiscount(d.id)}
                        className="text-[13px] font-medium text-[#0071E3]"
                      >
                        {d.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteDiscount(d.id, d.kode)}
                        className="text-[13px] font-medium text-[#D70015]"
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-[13px] min-w-[580px]">
                <thead>
                  <tr className="border-b border-[#E5E5EA] text-[#86868B] text-[12px]">
                    <th className="py-2.5 font-medium">Kode</th>
                    <th className="py-2.5 font-medium">Promo</th>
                    <th className="py-2.5 font-medium">Potongan</th>
                    <th className="py-2.5 font-medium">Min. Belanja</th>
                    <th className="py-2.5 font-medium">Status</th>
                    <th className="py-2.5 text-right font-medium">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E5EA]">
                  {discounts.map((d) => (
                    <tr key={d.id} className="hover:bg-[#FAFAFC] transition-colors">
                      <td className="py-3.5 font-semibold text-[#1D1D1F]">{d.kode}</td>
                      <td className="py-3.5 text-[#424245]">{d.nama}</td>
                      <td className="py-3.5 font-semibold text-[#1D1D1F] tabular-nums">
                        {d.tipe === 'persen' ? `${d.nilai}%` : formatIDR(d.nilai)}
                      </td>
                      <td className="py-3.5 text-[#6E6E73] tabular-nums">{formatIDR(d.minBelanja)}</td>
                      <td className="py-3.5">
                        <span className={`font-medium ${d.aktif ? 'text-[#1D7F3E]' : 'text-[#86868B]'}`}>
                          {d.aktif ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="py-3.5 text-right">
                        <div className="inline-flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => handleOpenEditDiscount(d)}
                            className="text-[13px] font-medium text-[#1D1D1F] hover:underline cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleDiscount(d.id)}
                            className="text-[13px] font-medium text-[#0071E3] hover:underline cursor-pointer"
                          >
                            {d.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteDiscount(d.id, d.kode)}
                            className="text-[13px] font-medium text-[#D70015] hover:underline cursor-pointer"
                          >
                            Hapus
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* TAB 5: USERS & ROLES */}
        {activeTab === 'users' && (
          <section className="bg-white rounded-[22px] p-5 sm:p-7 shadow-[0_1px_3px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.05] space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E5E5EA]">
              <div>
                <h2 className="text-[19px] font-semibold tracking-[-0.015em] text-[#1D1D1F]">
                  Pengguna &amp; Hak Akses
                </h2>
                <p className="text-[13px] text-[#6E6E73] mt-0.5">
                  Kelola role Admin dan Buyer atau tambah akun tim baru.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => { setUserSearch(e.target.value); setUserPage(1); }}
                  placeholder="Cari nama / email..."
                  className="h-[36px] w-44 px-3 rounded-[10px] bg-[#767680]/[0.12] text-[13px] text-[#1D1D1F] placeholder:text-[#8E8E93] focus:outline-none focus-visible:ring-0"
                />
                <AppleSelect
                  value={userRoleFilter}
                  onChange={(val) => { setUserRoleFilter(val); setUserPage(1); }}
                  options={[
                    { value: 'all', label: 'Semua Role' },
                    { value: 'admin', label: 'Admin' },
                    { value: 'buyer', label: 'Pembeli' },
                  ]}
                  className="w-36"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setUserFormError('');
                  setShowAddUserModal(true);
                }}
                className="h-[38px] px-4 rounded-[980px] bg-[#0071E3] hover:bg-[#0077ED] text-white text-[13px] font-medium inline-flex items-center gap-1.5 self-start sm:self-auto transition-colors cursor-pointer"
              >
                <UserPlus size={15} />
                <span>Tambah Pengguna</span>
              </button>
            </div>

            {/* Mobile Apple Cards: Pengguna */}
            <div className="md:hidden divide-y divide-[#E5E5EA]">
              {usersList
                .filter((u) => {
                  const matchRole = userRoleFilter === 'all' || u.role === userRoleFilter;
                  const q = userSearch.trim().toLowerCase();
                  const matchSearch =
                    !q ||
                    (u.name || '').toLowerCase().includes(q) ||
                    (u.email || '').toLowerCase().includes(q);
                  return matchRole && matchSearch;
                })
                .slice((userPage - 1) * 10, userPage * 10)
                .map((u) => {
                  const isSelf = user && String(user.id) === String(u.id);
                  return (
                    <div key={u.id} className="py-3.5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-[14px] text-[#1D1D1F] truncate">
                            {u.name} {isSelf && <span className="text-[12px] font-normal text-[#86868B]">(Anda)</span>}
                          </p>
                          <p className="text-[12px] text-[#6E6E73] truncate">{u.email}</p>
                        </div>
                        <span className={`text-[12px] font-semibold px-2.5 py-0.5 rounded-full shrink-0 ${u.isActive !== false ? 'bg-[#34C759]/15 text-[#1A7F37]' : 'bg-[#FF3B30]/15 text-[#D70015]'}`}>
                          {u.isActive !== false ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[12px] text-[#6E6E73]">
                        <span>{u.phone || '—'} · <span className="capitalize font-medium text-[#1D1D1F]">{u.role}</span></span>
                        {!isSelf && (
                          <div className="inline-flex items-center gap-2.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleChangeUserRole(u)}
                              className="px-3 py-1 rounded-full bg-[#F5F5F7] text-[#1D1D1F] font-medium"
                            >
                              Jadikan {u.role === 'admin' ? 'Buyer' : 'Admin'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleUserActive(u)}
                              className="text-[#D70015] font-medium"
                            >
                              {u.isActive !== false ? 'Nonaktifkan' : 'Aktifkan'}
                            </button>
                            {u.role !== 'admin' && (
                              <button
                                type="button"
                                onClick={() => handleDeleteUser(u)}
                                className="text-[#D70015] font-medium"
                              >
                                Hapus
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-[13px] min-w-[600px]">
                <thead>
                  <tr className="border-b border-[#E5E5EA] text-[#86868B] text-[12px]">
                    <th className="py-2.5 font-medium">Nama &amp; Email</th>
                    <th className="py-2.5 font-medium">WhatsApp</th>
                    <th className="py-2.5 font-medium">Role</th>
                    <th className="py-2.5 font-medium">Status</th>
                    <th className="py-2.5 text-right font-medium">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E5EA]">
                  {usersList
                    .filter((u) => {
                      const matchRole =
                        userRoleFilter === 'all' ||
                        (userRoleFilter === 'admin' ? u.role === 'admin' : u.role !== 'admin');
                      const q = userSearch.trim().toLowerCase();
                      const matchSearch =
                        !q ||
                        (u.name || '').toLowerCase().includes(q) ||
                        (u.email || '').toLowerCase().includes(q);
                      return matchRole && matchSearch;
                    })
                    .slice((userPage - 1) * 10, userPage * 10)
                    .map((u) => {
                    const isSelf = user && String(user.id) === String(u.id);
                    return (
                      <tr key={u.id} className="hover:bg-[#FAFAFC] transition-colors">
                        <td className="py-3.5 pr-3">
                          <p className="font-semibold text-[#1D1D1F]">
                            {u.name}{' '}
                            {isSelf && <span className="text-[12px] font-normal text-[#86868B]">(Anda)</span>}
                          </p>
                          <p className="text-[12px] text-[#6E6E73]">{u.email}</p>
                        </td>
                        <td className="py-3.5 text-[#424245]">{u.phone || '—'}</td>
                        <td className="py-3.5 font-medium text-[#1D1D1F] capitalize">{u.role}</td>
                        <td className="py-3.5">
                          <span
                            className={`font-medium ${
                              u.isActive !== false ? 'text-[#1D7F3E]' : 'text-[#D70015]'
                            }`}
                          >
                            {u.isActive !== false ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </td>
                        <td className="py-3.5 text-right">
                          {isSelf ? (
                            <span className="text-[12px] text-[#86868B]">Sesi aktif</span>
                          ) : (
                            <div className="inline-flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() => handleChangeUserRole(u)}
                                className="h-[32px] px-3.5 rounded-[980px] bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[#1D1D1F] text-[12px] font-medium transition-colors cursor-pointer"
                              >
                                Jadikan {u.role === 'admin' ? 'Buyer' : 'Admin'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleUserActive(u)}
                                className="text-[12px] font-medium text-[#D70015] hover:underline cursor-pointer"
                              >
                                {u.isActive !== false ? 'Nonaktifkan' : 'Aktifkan'}
                              </button>
                              {u.role !== 'admin' && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteUser(u)}
                                  className="text-[12px] font-medium text-[#D70015] hover:underline cursor-pointer"
                                >
                                  Hapus
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {usersList.length > 10 && (
              <div className="flex items-center justify-between pt-3 text-[12px] text-[#6E6E73]">
                <span>Halaman {userPage}</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={userPage <= 1}
                    onClick={() => setUserPage((p) => Math.max(1, p - 1))}
                    className="h-[30px] px-3 rounded-[980px] bg-[#F5F5F7] disabled:opacity-40 text-[#1D1D1F] cursor-pointer"
                  >
                    Sebelumnya
                  </button>
                  <button
                    type="button"
                    disabled={userPage * 10 >= usersList.length}
                    onClick={() => setUserPage((p) => p + 1)}
                    className="h-[30px] px-3 rounded-[980px] bg-[#F5F5F7] disabled:opacity-40 text-[#1D1D1F] cursor-pointer"
                  >
                    Berikutnya
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* TAB 6: AUDIT LOG */}
        {activeTab === 'audit' && (
          <section className="bg-white rounded-[22px] p-5 sm:p-7 shadow-[0_1px_3px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.05] space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E5E5EA]">
              <div>
                <h2 className="text-[19px] font-semibold tracking-[-0.015em] text-[#1D1D1F]">
                  Audit Log Aktivitas Admin
                </h2>
                <p className="text-[13px] text-[#6E6E73] mt-0.5">
                  Rekam jejak otomatis setiap perubahan pembayaran, status, produk, dan ekspor laporan.
                </p>
              </div>
              {auditLogs.length > 0 && (
                <div className="flex items-center gap-2 self-start sm:self-auto">
                  <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-[#F5F5F7] text-[#6E6E73]">
                    Append-Only (Terkunci)
                  </span>
                  <button
                    type="button"
                    onClick={handleExportAuditCsv}
                    className="inline-flex items-center gap-1.5 h-[34px] px-3.5 rounded-[980px] bg-[#0071E3] hover:bg-[#0077ED] text-[12px] font-medium text-white transition-colors cursor-pointer"
                  >
                    <Download size={13} />
                    <span>Export CSV</span>
                  </button>
                </div>
              )}
            </div>

            {auditLogs.length === 0 ? (
              <div className="py-10 text-center text-[13px] text-[#6E6E73]">
                Belum ada aktivitas admin yang tercatat pada sesi ini.
              </div>
            ) : (
              <>
              <div className="divide-y divide-[#E5E5EA]">
                {auditLogs.map((log) => {
                  const dotColor =
                    log.aksi === 'LOGIN_FAILED'
                      ? 'bg-[#D70015]'
                      : log.aksi === 'ADMIN_LOGIN' || log.aksi === 'USER_LOGIN'
                      ? 'bg-[#1D7F3E]'
                      : log.aksi === 'ADMIN_LOGOUT' || log.aksi === 'USER_LOGOUT'
                      ? 'bg-[#86868B]'
                      : 'bg-[#0071E3]';
                  return (
                    <button
                      key={log.id}
                      type="button"
                      onClick={() => setDetailAuditModal(log)}
                      className="w-full py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-[13px] text-left hover:bg-[#F5F5F7]/70 px-2 -mx-2 rounded-xl transition-colors cursor-pointer"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`w-2 h-2 rounded-full ${dotColor} shrink-0`} />
                          <span className="font-semibold text-[#1D1D1F] shrink-0">{log.aksi}</span>
                          <span className="text-[#6E6E73] truncate">{log.target}</span>
                        </div>
                        {(log.perangkat || log.lokasi) && (
                          <p className="text-[11px] text-[#86868B] pl-4 truncate">
                            {log.perangkat || 'Browser'}{log.lokasi ? ` · ${log.lokasi}` : ''}
                          </p>
                        )}
                      </div>
                      <div className="text-[12px] text-[#0071E3] font-medium tabular-nums shrink-0 pl-4 sm:pl-0">
                        {log.aktor} · {formatDate(log.waktu)} ›
                      </div>
                    </button>
                  );
                })}
              </div>
              {filteredOrders.length > ORDERS_PER_PAGE && (
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-[#E5E5EA]">
                  <span className="text-[12px] text-[#6E6E73] tabular-nums">
                    Menampilkan {(ordersPage - 1) * ORDERS_PER_PAGE + 1}–
                    {Math.min(ordersPage * ORDERS_PER_PAGE, filteredOrders.length)} dari {filteredOrders.length} pesanan
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={ordersPage <= 1}
                      onClick={() => setOrdersPage((p) => Math.max(1, p - 1))}
                      className="h-[34px] px-3.5 rounded-[980px] bg-[#F5F5F7] hover:bg-[#E8E8ED] disabled:opacity-40 text-[12px] font-medium text-[#1D1D1F] cursor-pointer disabled:cursor-not-allowed"
                    >
                      Sebelumnya
                    </button>
                    <span className="text-[12px] font-medium text-[#1D1D1F] tabular-nums px-1.5">
                      {ordersPage} / {totalOrderPages}
                    </span>
                    <button
                      type="button"
                      disabled={ordersPage >= totalOrderPages}
                      onClick={() => setOrdersPage((p) => Math.min(totalOrderPages, p + 1))}
                      className="h-[34px] px-3.5 rounded-[980px] bg-[#F5F5F7] hover:bg-[#E8E8ED] disabled:opacity-40 text-[12px] font-medium text-[#1D1D1F] cursor-pointer disabled:cursor-not-allowed"
                    >
                      Berikutnya
                    </button>
                  </div>
                </div>
              )}
              </>
            )}
          </section>
        )}

        {/* MODAL: DETAIL PESANAN */}
        <AnimatePresence>
          {detailOrderModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setDetailOrderModal(null)}
                className="absolute inset-0 bg-black/35 backdrop-blur-md"
              />
              <motion.div
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                className="relative bg-white rounded-[24px] max-w-lg w-full p-6 shadow-2xl z-10 space-y-4 max-h-[88vh] overflow-y-auto border border-black/5"
              >
                <div className="flex items-center justify-between border-b border-[#E5E5EA] pb-3">
                  <div>
                    <h3 className="text-[17px] font-semibold text-[#1D1D1F]">Detail Pesanan #{detailOrderModal.nomorPesanan}</h3>
                    <p className="text-[12px] text-[#6E6E73]">{formatDate(detailOrderModal.tanggal)} · {detailOrderModal.status}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDetailOrderModal(null)}
                    className="w-8 h-8 rounded-full bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F] flex items-center justify-center cursor-pointer"
                  >
                    <X size={16} />
                  </button>
                </div>
                <div className="space-y-3 text-[13px]">
                  <div className="p-3.5 rounded-2xl bg-[#F5F5F7] space-y-1">
                    <p className="font-semibold text-[#1D1D1F]">{detailOrderModal.customer?.nama || '-'}</p>
                    <p className="text-[#6E6E73]">{detailOrderModal.customer?.telepon || '-'} · {detailOrderModal.customer?.email || '-'}</p>
                    <p className="text-[#424245]">{detailOrderModal.customer?.alamat || '-'}</p>
                  </div>
                  <div className="divide-y divide-[#E5E5EA]">
                    {(detailOrderModal.items || []).map((item, idx) => (
                      <div key={idx} className="py-2 flex items-center justify-between gap-2">
                        <span className="text-[#1D1D1F] font-medium">{item.nama} ({item.jumlah || item.qty || 1}x)</span>
                        <span className="tabular-nums font-semibold text-[#1D1D1F]">{formatIDR((item.harga || 0) * (item.jumlah || item.qty || 1))}</span>
                      </div>
                    ))}
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#F5F5F7] space-y-1.5 text-[12px]">
                    <div className="flex justify-between"><span className="text-[#6E6E73]">Metode Bayar</span><span className="font-medium text-[#1D1D1F]">{detailOrderModal.metodeBayar || '-'}</span></div>
                    <div className="flex justify-between"><span className="text-[#6E6E73]">Kurir &amp; Resi</span><span className="font-medium text-[#1D1D1F]">{detailOrderModal.kurir || '-'} {detailOrderModal.resi ? `(${detailOrderModal.resi})` : ''}</span></div>
                    <div className="flex justify-between text-[14px] pt-1 border-t border-[#E5E5EA]"><span className="font-semibold text-[#1D1D1F]">Total</span><span className="font-bold text-[#1D1D1F] tabular-nums">{formatIDR(detailOrderModal.total || 0)}</span></div>
                  </div>

                  {detailOrderModal.paymentProofUrl && (
                    <div className="p-3.5 rounded-2xl bg-[#F5F5F7] flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <AuthProofImg
                          src={detailOrderModal.paymentProofUrl}
                          alt="Bukti bayar"
                          className="w-12 h-12 rounded-xl object-cover bg-white shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-medium text-[#1D1D1F] text-[13px]">Bukti Pembayaran</p>
                          <p className="text-[11px] text-[#6E6E73] truncate">
                            {detailOrderModal.paymentNotes || 'Ketuk Lihat Bukti untuk memperbesar'}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPreviewProofModal(detailOrderModal)}
                        className="h-[34px] px-3.5 rounded-[980px] bg-white hover:bg-[#E8E8ED] text-[12px] font-medium text-[#1D1D1F] inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        <Eye size={13} />
                        <span>Lihat Bukti</span>
                      </button>
                    </div>
                  )}

                  {/* Admin Operational Actions (Mobile & Desktop Responsive) */}
                  <div className="pt-2 border-t border-[#E5E5EA] grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2">
                    {detailOrderModal.paymentStatus === 'awaiting_verification' && (
                      <>
                        <button
                          type="button"
                          onClick={async () => {
                            const id = detailOrderModal.id;
                            await handleVerifyPayment(id, 'approve');
                            setDetailOrderModal(null);
                          }}
                          className="w-full sm:w-auto h-[40px] px-4 rounded-[980px] bg-[#0071E3] hover:bg-[#0077ED] text-white text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <CheckCircle2 size={15} />
                          <span>Setujui Bayar</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const id = detailOrderModal.id;
                            await handleVerifyPayment(id, 'reject');
                            setDetailOrderModal(null);
                          }}
                          className="w-full sm:w-auto h-[40px] px-4 rounded-[980px] bg-[#D70015]/10 hover:bg-[#D70015] text-[#D70015] hover:text-white text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <XCircle size={15} />
                          <span>Tolak Bukti</span>
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const ord = detailOrderModal;
                        setDetailOrderModal(null);
                        handleOpenTrackingModal(ord);
                      }}
                      className="w-full sm:w-auto h-[40px] px-4 rounded-[980px] bg-[#1D1D1F] hover:bg-[#333336] text-white text-[13px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Truck size={15} />
                      <span>Update Status &amp; Resi</span>
                    </button>
                    {onViewOrder && (
                      <button
                        type="button"
                        onClick={() => {
                          const num = detailOrderModal.nomorPesanan;
                          setDetailOrderModal(null);
                          onViewOrder(num);
                        }}
                        className="w-full sm:w-auto h-[40px] px-4 rounded-[980px] bg-[#F5F5F7] hover:bg-[#E8E8ED] text-[#1D1D1F] text-[13px] font-medium inline-flex items-center justify-center gap-1.5 sm:ml-auto transition-colors cursor-pointer"
                      >
                        <Eye size={15} />
                        <span>Halaman Invoice</span>
                      </button>
                    )}
                  </div>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* MODAL: DETAIL AUDIT LOG */}
        <AnimatePresence>
          {detailAuditModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setDetailAuditModal(null)}
                className="absolute inset-0 bg-black/35 backdrop-blur-md"
              />
              <motion.div
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                className="relative bg-white rounded-[24px] max-w-md w-full p-6 shadow-2xl z-10 space-y-4 border border-black/5"
              >
                <div className="flex items-center justify-between border-b border-[#E5E5EA] pb-3">
                  <h3 className="text-[17px] font-semibold text-[#1D1D1F]">Detail Audit Log</h3>
                  <button
                    type="button"
                    onClick={() => setDetailAuditModal(null)}
                    className="w-8 h-8 rounded-full bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F] flex items-center justify-center cursor-pointer"
                  >
                    <X size={16} />
                  </button>
                </div>
                <div className="p-4 rounded-2xl bg-[#F5F5F7] space-y-2 text-[13px]">
                  <div><span className="text-[#6E6E73] block text-[11px]">Aksi</span><span className="font-semibold text-[#1D1D1F]">{detailAuditModal.aksi}</span></div>
                  <div><span className="text-[#6E6E73] block text-[11px]">Target</span><span className="font-medium text-[#1D1D1F]">{detailAuditModal.target}</span></div>
                  <div><span className="text-[#6E6E73] block text-[11px]">Aktor</span><span className="font-medium text-[#1D1D1F]">{detailAuditModal.aktor}</span></div>
                  <div><span className="text-[#6E6E73] block text-[11px]">Peran</span><span className="font-medium text-[#1D1D1F]">{detailAuditModal.role || 'admin'}</span></div>
                  <div><span className="text-[#6E6E73] block text-[11px]">Lokasi / Host</span><span className="font-medium text-[#1D1D1F]">{detailAuditModal.lokasi || '-'}</span></div>
                  <div><span className="text-[#6E6E73] block text-[11px]">Perangkat &amp; Browser</span><span className="font-medium text-[#1D1D1F]">{detailAuditModal.perangkat || '-'}</span></div>
                  <div><span className="text-[#6E6E73] block text-[11px]">Waktu</span><span className="font-medium text-[#1D1D1F] tabular-nums">{formatDate(detailAuditModal.waktu)}</span></div>
                  <div><span className="text-[#6E6E73] block text-[11px]">ID Log</span><span className="font-mono text-[12px] text-[#6E6E73]">{detailAuditModal.id}</span></div>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* TAB 7: SERVICE BOOKINGS */}
        {activeTab === 'services' && (
          <section className="bg-white rounded-[22px] p-5 sm:p-7 shadow-[0_1px_3px_rgba(0,0,0,0.04)] ring-1 ring-black/[0.05] space-y-5">
            <div className="pb-4 border-b border-[#E5E5EA] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-[19px] font-semibold tracking-[-0.015em] text-[#1D1D1F]">
                  Tiket Booking Servis IT
                </h2>
                <p className="text-[13px] text-[#6E6E73] mt-0.5">
                  Catat tiket walk-in/WhatsApp, cari tiket, dan ubah status pengerjaan Workshop Depok secara real-time.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddServiceForm((v) => !v)}
                className="px-4 py-2 rounded-full bg-[#0071E3] text-white text-[13px] font-medium hover:bg-[#0077ED] transition-colors inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Plus size={15} />
                <span>{showAddServiceForm ? 'Tutup Form' : 'Buat Tiket Servis'}</span>
              </button>
            </div>

            {showAddServiceForm && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await createServiceBookingApi(newServiceForm);
                  if (!res.success) {
                    showToast(res.error || 'Gagal membuat tiket servis.', 'error');
                    return;
                  }
                  const refreshed = await fetchAdminBookingsApi();
                  if (Array.isArray(refreshed)) {
                    setServiceBookings(refreshed);
                  } else if (Array.isArray(res.list)) {
                    setServiceBookings(res.list);
                  }
                  recordAudit('Buat Tiket Servis', `${res.data?.ticket || 'Baru'} · ${newServiceForm.device}`);
                  showToast(`Tiket servis ${res.data?.ticket || ''} berhasil dicatat.`);
                  setNewServiceForm({
                    name: '',
                    phone: '',
                    device: '',
                    serviceType: SERVICE_TYPES[0],
                    date: new Date().toISOString().slice(0, 10),
                    slot: WORKSHOP_SLOTS[0],
                    notes: ''
                  });
                  setShowAddServiceForm(false);
                }}
                className="bg-[#F5F5F7] rounded-[18px] p-4 sm:p-5 space-y-3 text-[13px]"
              >
                <p className="font-semibold text-[#1D1D1F]">Catat Tiket Servis Baru (Walk-in / WhatsApp)</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Nama Pelanggan"
                    value={newServiceForm.name}
                    onChange={(e) => setNewServiceForm((f) => ({ ...f, name: e.target.value }))}
                    className="tc-input bg-white"
                  />
                  <input
                    type="tel"
                    required
                    placeholder="No. WhatsApp / HP"
                    value={newServiceForm.phone}
                    onChange={(e) => setNewServiceForm((f) => ({ ...f, phone: e.target.value }))}
                    className="tc-input bg-white"
                  />
                </div>
                <input
                  type="text"
                  required
                  placeholder="Perangkat (contoh: ThinkPad T14 Gen 2)"
                  value={newServiceForm.device}
                  onChange={(e) => setNewServiceForm((f) => ({ ...f, device: e.target.value }))}
                  className="tc-input bg-white"
                />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <AppleSelect
                    value={newServiceForm.serviceType}
                    onChange={(val) => setNewServiceForm((f) => ({ ...f, serviceType: val }))}
                    options={SERVICE_TYPES}
                  />
                  <input
                    type="date"
                    required
                    value={newServiceForm.date}
                    onChange={(e) => setNewServiceForm((f) => ({ ...f, date: e.target.value }))}
                    className="tc-input bg-white"
                  />
                  <AppleSelect
                    value={newServiceForm.slot}
                    onChange={(val) => setNewServiceForm((f) => ({ ...f, slot: val }))}
                    options={WORKSHOP_SLOTS.map((s) => ({ value: s, label: `${s} WIB` }))}
                  />
                </div>
                <input
                  type="text"
                  placeholder="Keluhan / Catatan teknisi (opsional)"
                  value={newServiceForm.notes}
                  onChange={(e) => setNewServiceForm((f) => ({ ...f, notes: e.target.value }))}
                  className="tc-input bg-white"
                />
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowAddServiceForm(false)}
                    className="px-4 py-2 rounded-full bg-white text-[#1D1D1F] text-[13px] font-medium hover:bg-[#E5E5EA] transition-colors cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-full bg-[#1D1D1F] text-white text-[13px] font-medium hover:bg-black transition-colors cursor-pointer"
                  >
                    Simpan Tiket
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 relative">
                <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#86868B]" />
                <input
                  type="text"
                  value={serviceSearch}
                  onChange={(e) => setServiceSearch(e.target.value)}
                  placeholder="Cari nomor tiket, nama, HP, atau perangkat..."
                  className="w-full h-10 pl-9 pr-3.5 rounded-full bg-[#F5F5F7] text-[13px] text-[#1D1D1F] placeholder-[#86868B] outline-none focus:ring-2 focus:ring-[#0071E3]/25"
                />
              </div>
              <AppleSelect
                value={serviceStatusFilter}
                onChange={setServiceStatusFilter}
                options={[
                  { value: 'all', label: 'Semua Status' },
                  ...SERVICE_STATUSES.map((st) => ({ value: st, label: st }))
                ]}
              />
            </div>

            {(() => {
              const q = serviceSearch.trim().toLowerCase();
              const filteredServices = serviceBookings.filter((b) => {
                const matchStatus = serviceStatusFilter === 'all' || b.status === serviceStatusFilter;
                const matchQuery =
                  !q ||
                  [b.ticket, b.name, b.phone, b.device, b.serviceType, b.notes]
                    .filter(Boolean)
                    .some((val) => String(val).toLowerCase().includes(q));
                return matchStatus && matchQuery;
              });
              if (filteredServices.length === 0) {
                return (
                  <p className="py-8 text-center text-[13px] text-[#6E6E73]">
                    {serviceBookings.length === 0
                      ? 'Belum ada tiket booking servis.'
                      : 'Tidak ada tiket servis yang cocok dengan filter pencarian.'}
                  </p>
                );
              }
              return (
                <div className="divide-y divide-[#E5E5EA]">
                  {filteredServices.map((b) => (
                    <div key={b.ticket} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0 space-y-0.5">
                        <p className="font-semibold text-[14px] text-[#1D1D1F]">
                          {b.ticket} · {b.device}
                        </p>
                        <p className="text-[12px] text-[#6E6E73]">
                          {b.name} ({b.phone}) · {b.serviceType} · {b.date} {b.slot} WIB
                        </p>
                        {b.notes && (
                          <p className="text-[12px] text-[#424245]">
                            Catatan: {b.notes}
                          </p>
                        )}
                      </div>
                      <div className="w-full sm:w-44 shrink-0">
                        <AppleSelect
                          value={b.status}
                          onChange={async (val) => {
                            const res = await updateBookingStatusApi(b.ticket, val);
                            if (res.success) {
                              setServiceBookings(res.list);
                              recordAudit('Update Status Servis', `${b.ticket} -> ${val}`);
                              showToast(`Status tiket ${b.ticket} diubah ke ${val}.`);
                            }
                          }}
                          options={SERVICE_STATUSES}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}
          </section>
        )}

        {/* MODAL: PREVIEW BUKTI BAYAR */}
        <AnimatePresence>
          {previewProofModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setPreviewProofModal(null)}
                className="absolute inset-0 bg-black/35 backdrop-blur-md"
              />
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="relative bg-white rounded-[24px] max-w-md w-full p-6 shadow-tc-lift ring-1 ring-black/[0.06] z-10 space-y-4"
              >
                <div className="flex items-center justify-between border-b border-[#ECEFF4] pb-3">
                  <h3 className="font-display text-lg font-bold text-[#1D2129]">
                    Bukti Bayar #{previewProofModal.nomorPesanan}
                  </h3>
                  <button
                    onClick={() => setPreviewProofModal(null)}
                    aria-label="Tutup preview bukti pembayaran"
                    className="w-9 h-9 rounded-xl text-[#8692A3] hover:text-[#1D2129] hover:bg-[#ECEFF4] flex items-center justify-center"
                  >
                    <X size={18} />
                  </button>
                </div>
                <div className="bg-[#F7F8FA] rounded-[20px] p-3 ring-1 ring-black/[0.06] text-center">
                  <AuthProofImg
                    src={previewProofModal.paymentProofUrl}
                    alt="Bukti Pembayaran"
                    className="max-h-72 mx-auto rounded-xl object-contain"
                  />
                </div>
                <div className="text-xs text-[#4F627A] space-y-1">
                  <p>
                    <strong className="text-[#1D2129]">Total Tagihan:</strong>{' '}
                    {formatIDR(previewProofModal.total)}
                  </p>
                  <p>
                    <strong className="text-[#1D2129]">Metode:</strong> {previewProofModal.metodeBayar}
                  </p>
                  {previewProofModal.paymentNotes && (
                    <p>
                      <strong className="text-[#1D2129]">Catatan Pembeli:</strong>{' '}
                      {previewProofModal.paymentNotes}
                    </p>
                  )}
                </div>
                {previewProofModal.paymentStatus === 'awaiting_verification' && (
                  <div className="flex gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        handleVerifyPayment(previewProofModal.id, 'approve');
                        setPreviewProofModal(null);
                      }}
                      className="flex-1 h-[42px] rounded-[980px] bg-[#0071E3] hover:bg-[#0077ED] text-white text-[13px] font-normal transition-colors cursor-pointer"
                    >
                      Setujui Bayar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        handleVerifyPayment(previewProofModal.id, 'reject');
                        setPreviewProofModal(null);
                      }}
                      className="flex-1 h-[42px] rounded-[980px] border border-[#D70015] text-[#D70015] hover:bg-[#D70015] hover:text-white text-[13px] font-normal transition-colors cursor-pointer"
                    >
                      Tolak Bukti
                    </button>
                  </div>
                )}
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* MODAL: UPDATE STATUS & RESI */}
        <AnimatePresence>
          {trackingModalOrder && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setTrackingModalOrder(null)}
                className="fixed inset-0 bg-black/35 backdrop-blur-md"
              />
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="relative bg-white rounded-[24px] max-w-md w-full p-6 shadow-tc-lift z-10 space-y-4 my-8 ring-1 ring-black/[0.06]"
              >
                <div className="flex items-center justify-between border-b border-[#ECEFF4] pb-3">
                  <div className="flex items-center gap-2">
                    <MapPin size={17} className="text-[#1D2129]" />
                    <h3 className="font-display text-lg font-bold text-[#1D2129]">
                      Update Status #{trackingModalOrder.nomorPesanan}
                    </h3>
                  </div>
                  <button
                    onClick={() => setTrackingModalOrder(null)}
                    aria-label="Tutup modal status"
                    className="w-9 h-9 rounded-xl text-[#8692A3] hover:text-[#1D2129] hover:bg-[#ECEFF4] flex items-center justify-center"
                  >
                    <X size={18} />
                  </button>
                </div>

                <form onSubmit={handleSaveTracking} className="space-y-3.5 text-xs">
                  <div>
                    <label className="block font-semibold text-[#323846] mb-1">Tahap Status Pesanan</label>
                    <AppleSelect
                      value={trackStatusKey}
                      onChange={setTrackStatusKey}
                      options={[
                        { value: 'pending', label: 'Menunggu Bayar' },
                        { value: 'awaiting_verification', label: 'Menunggu Verifikasi Admin' },
                        { value: 'paid', label: 'Dibayar (Lunas)' },
                        { value: 'processing', label: 'Dikemas & QC Teknisi (32 Titik)' },
                        { value: 'shipped', label: 'Dikirim Kurir' },
                        { value: 'completed', label: 'Selesai' },
                        { value: 'cancelled', label: 'Dibatalkan (Kembalikan Stok)' },
                      ]}
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-[#323846] mb-1">
                      Nomor Resi Ekspedisi (JNE / J&amp;T / SiCepat)
                    </label>
                    <input
                      type="text"
                      value={trackResi}
                      onChange={(e) => setTrackResi(e.target.value)}
                      placeholder="Contoh: JNE8827162519ID / JP1234567890"
                      className="tc-input "
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-[#323846] mb-1">Lokasi Checkpoint</label>
                    <input
                      type="text"
                      value={trackLocation}
                      onChange={(e) => setTrackLocation(e.target.value)}
                      placeholder="Depok (Workshop TECHCARE)"
                      className="tc-input"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-[#323846] mb-1">Catatan (Opsional)</label>
                    <textarea
                      rows={2}
                      value={trackNote}
                      onChange={(e) => setTrackNote(e.target.value)}
                      placeholder="Misal: QC selesai & paket di-pickup J&T Express."
                      className="tc-input min-h-[70px] resize-none"
                    />
                  </div>

                  <button type="submit" disabled={submittingTrack} className="tc-btn-primary w-full">
                    {submittingTrack ? 'Menyimpan...' : 'Simpan & Perbarui Tracking'}
                  </button>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
      )}

        {/* FULL-PAGE VIEW: ADD PRODUCT */}
        <AnimatePresence>
          {showAddProductModal && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              className="bg-[#F5F5F7] min-h-screen"
            >
              <div className="sticky top-0 z-10 bg-white/90 backdrop-blur-md border-b border-[#E5E5EA] px-4 sm:px-6 h-14 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setShowAddProductModal(false)}
                  className="inline-flex items-center gap-1.5 text-[14px] font-medium text-[#0071E3] hover:underline cursor-pointer"
                >
                  <ArrowLeft size={16} />
                  <span>Kembali ke Inventaris</span>
                </button>
                <span className="text-[13px] font-semibold text-[#1D1D1F]">Tambah Produk Baru</span>
              </div>
              <div className="max-w-2xl mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-20">
                <div className="bg-white rounded-[24px] p-6 sm:p-8 shadow-[0_1px_4px_rgba(0,0,0,0.06)] ring-1 ring-black/[0.05] space-y-5">
                  <div className="border-b border-[#ECEFF4] pb-3">
                    <h3 className="font-display text-xl font-semibold text-[#1D1D1F]">
                      Tambah Produk IT (&lt; 10 Juta)
                    </h3>
                    <p className="text-[12px] text-[#6E6E73] mt-0.5">
                      Lengkapi spesifikasi, harga, stok, dan foto unit sebelum dipublikasikan ke katalog.
                    </p>
                  </div>

                <form onSubmit={handleCreateProduct} className="space-y-3 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-[#323846] mb-1">Nama Produk *</label>
                      <input
                        type="text"
                        required
                        value={newProdName}
                        onChange={(e) => setNewProdName(e.target.value)}
                        placeholder="ThinkPad T14 / RAM 16GB"
                        className="tc-input"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#323846] mb-1">Brand</label>
                      <input
                        type="text"
                        value={newProdBrand}
                        onChange={(e) => setNewProdBrand(e.target.value)}
                        placeholder="ASUS / LENOVO / MSI / LOGITECH"
                        className="tc-input"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-[#323846] mb-1">Kategori</label>
                      <AppleSelect
                        value={newProdCategory}
                        onChange={setNewProdCategory}
                        options={collections.map((c) => ({ value: c.nama, label: c.nama }))}
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#323846] mb-1">Kondisi / Grade</label>
                      <input
                        type="text"
                        value={newProdKondisi}
                        onChange={(e) => setNewProdKondisi(e.target.value)}
                        className="tc-input"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div>
                      <label className="block font-semibold text-[#323846] mb-1">Harga (Rp) *</label>
                      <input
                        type="number"
                        required
                        min={1000}
                        max={9999999}
                        value={newProdPrice}
                        onChange={(e) => setNewProdPrice(e.target.value)}
                        placeholder="4500000"
                        className="tc-input"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#323846] mb-1">Harga Coret</label>
                      <input
                        type="number"
                        value={newProdOriginalPrice}
                        onChange={(e) => setNewProdOriginalPrice(e.target.value)}
                        placeholder="5800000"
                        className="tc-input"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#323846] mb-1">Stok</label>
                      <input
                        type="number"
                        min={0}
                        value={newProdStock}
                        onChange={(e) => setNewProdStock(e.target.value)}
                        className="tc-input"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#323846] mb-1">Berat (g)</label>
                      <input
                        type="number"
                        min={50}
                        value={newProdWeight}
                        onChange={(e) => setNewProdWeight(e.target.value)}
                        className="tc-input"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-[#323846] mb-1">Pilih Foto Produk</label>
                    <AppleSelect
                      value={newProdImagePreset}
                      onChange={setNewProdImagePreset}
                      options={IMAGE_PRESETS}
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-[#323846] mb-1">Deskripsi &amp; QC</label>
                    <textarea
                      rows={2}
                      value={newProdDeskripsi}
                      onChange={(e) => setNewProdDeskripsi(e.target.value)}
                      placeholder="Kondisi mulus, baterai sehat, sudah repasta..."
                      className="tc-input min-h-[70px] resize-none"
                    />
                  </div>

                  <button type="submit" disabled={submittingProduct} className="tc-btn-primary w-full">
                    {submittingProduct ? 'Menyimpan...' : 'Simpan ke Katalog'}
                  </button>
                </form>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* FULL-PAGE VIEW: EDIT PRODUCT */}
        <AnimatePresence>
          {editingProduct && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              className="bg-[#F5F5F7] min-h-screen"
            >
              <div className="sticky top-0 z-10 bg-white/90 backdrop-blur-md border-b border-[#E5E5EA] px-4 sm:px-6 h-14 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="inline-flex items-center gap-1.5 text-[14px] font-medium text-[#0071E3] hover:underline cursor-pointer"
                >
                  <ArrowLeft size={16} />
                  <span>Kembali ke Inventaris</span>
                </button>
                <span className="text-[13px] font-semibold text-[#1D1D1F]">Edit Produk</span>
              </div>
              <div className="max-w-2xl mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-20">
                <div className="bg-white rounded-[24px] p-6 sm:p-8 shadow-[0_1px_4px_rgba(0,0,0,0.06)] ring-1 ring-black/[0.05] space-y-5">
                  <div className="border-b border-[#ECEFF4] pb-3">
                    <h3 className="font-display text-xl font-semibold text-[#1D1D1F]">Edit Produk Lengkap</h3>
                    <p className="text-[12px] text-[#6E6E73] mt-0.5">
                      Perubahan langsung tersinkronisasi ke katalog &amp; database MySQL.
                    </p>
                  </div>

                <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
                  <div>
                    <label className="block font-semibold text-[#323846] mb-1">Ganti Gambar Produk</label>
                    <div className="flex items-center gap-3">
                      {editImage && (
                        <img src={editImage} alt={editName} className="w-14 h-14 rounded-2xl object-contain bg-[#F5F5F7] p-1.5 shrink-0 border border-black/5" />
                      )}
                      <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#F2F2F7] hover:bg-[#E5E5EA] text-[13px] font-medium text-[#1D1D1F] cursor-pointer transition-colors">
                        <span>Ganti Foto</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            const r = new FileReader();
                            r.onloadend = () => {
                              const img = new Image();
                              img.onload = () => {
                                const maxW = 720;
                                const scale = img.width > maxW ? maxW / img.width : 1;
                                const c = document.createElement('canvas');
                                c.width = Math.round(img.width * scale);
                                c.height = Math.round(img.height * scale);
                                const ctx = c.getContext('2d');
                                if (ctx) {
                                  ctx.drawImage(img, 0, 0, c.width, c.height);
                                  setEditImage(c.toDataURL('image/jpeg', 0.78));
                                } else {
                                  setEditImage(r.result);
                                }
                              };
                              img.src = r.result;
                            };
                            r.readAsDataURL(f);
                          }}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-[#323846] mb-1">Nama Produk</label>
                      <input
                        type="text"
                        required
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="tc-input"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#323846] mb-1">Brand</label>
                      <input
                        type="text"
                        value={editBrand}
                        onChange={(e) => setEditBrand(e.target.value)}
                        className="tc-input"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-[#323846] mb-1">Kategori</label>
                      <AppleSelect
                        value={editCategory}
                        onChange={setEditCategory}
                        options={collections.map((c) => ({ value: c.nama, label: c.nama }))}
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#323846] mb-1">Kondisi</label>
                      <input
                        type="text"
                        value={editKondisi}
                        onChange={(e) => setEditKondisi(e.target.value)}
                        className="tc-input"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    <div className="col-span-2 sm:col-span-1">
                      <label className="block font-semibold text-[#323846] mb-1">Harga (Rp)</label>
                      <input
                        type="number"
                        min={1000}
                        max={9999999}
                        value={editPrice}
                        onChange={(e) => setEditPrice(e.target.value)}
                        className="tc-input"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#323846] mb-1">Stok Unit</label>
                      <input
                        type="number"
                        min={0}
                        value={editStock}
                        onChange={(e) => setEditStock(e.target.value)}
                        className="tc-input"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[#323846] mb-1">Berat (g)</label>
                      <input
                        type="number"
                        min={50}
                        value={editWeight}
                        onChange={(e) => setEditWeight(e.target.value)}
                        className="tc-input"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-[#323846] mb-1">Deskripsi</label>
                    <textarea
                      rows={2}
                      value={editDeskripsi}
                      onChange={(e) => setEditDeskripsi(e.target.value)}
                      className="tc-input min-h-[70px] resize-none"
                    />
                  </div>

                  <button type="submit" disabled={submittingEdit} className="tc-btn-primary w-full">
                    <Check size={15} />
                    <span>{submittingEdit ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
                  </button>
                </form>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* MODAL: CATEGORY */}
        <AnimatePresence>
          {showCategoryModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setShowCategoryModal(false)}
                className="absolute inset-0 bg-black/35 backdrop-blur-md"
              />
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="relative bg-white rounded-[24px] max-w-md w-full p-6 shadow-tc-lift z-10 space-y-4 ring-1 ring-black/[0.06]"
              >
                <div className="flex items-center justify-between border-b border-[#ECEFF4] pb-3">
                  <h3 className="font-display text-lg font-bold text-[#1D2129]">
                    {editingCategory ? 'Edit Kategori' : 'Tambah Kategori Baru'}
                  </h3>
                  <button
                    onClick={() => setShowCategoryModal(false)}
                    aria-label="Tutup modal kategori"
                    className="w-9 h-9 rounded-xl text-[#8692A3] hover:text-[#1D2129] hover:bg-[#ECEFF4] flex items-center justify-center"
                  >
                    <X size={18} />
                  </button>
                </div>

                <form onSubmit={handleSaveCategory} className="space-y-3 text-xs">
                  <div>
                    <label className="block font-semibold text-[#323846] mb-1">Nama Kategori *</label>
                    <input
                      type="text"
                      required
                      value={catName}
                      onChange={(e) => setCatName(e.target.value)}
                      placeholder="Mis. Networking & Router"
                      className="tc-input"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#323846] mb-1">Tagline Singkat</label>
                    <input
                      type="text"
                      value={catTagline}
                      onChange={(e) => setCatTagline(e.target.value)}
                      placeholder="Perangkat jaringan dan router kantor"
                      className="tc-input"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#323846] mb-1">Foto Kategori</label>
                    <AppleSelect
                      value={catImage}
                      onChange={setCatImage}
                      options={
                        catImage && !IMAGE_PRESETS.some((p) => p.value === catImage)
                          ? [{ value: catImage, label: 'Foto Kategori Saat Ini' }, ...IMAGE_PRESETS]
                          : IMAGE_PRESETS
                      }
                    />
                  </div>
                  <button type="submit" disabled={submittingCat} className="tc-btn-primary w-full">
                    {submittingCat ? 'Menyimpan...' : 'Simpan Kategori'}
                  </button>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* MODAL: ADD DISCOUNT */}
        <AnimatePresence>
          {showAddDiscountModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setShowAddDiscountModal(false)}
                className="absolute inset-0 bg-black/35 backdrop-blur-md"
              />
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="relative bg-white rounded-[24px] max-w-md w-full p-6 shadow-tc-lift z-10 space-y-4 ring-1 ring-black/[0.06]"
              >
                <div className="flex items-center justify-between border-b border-[#ECEFF4] pb-3">
                  <h3 className="font-display text-lg font-bold text-[#1D2129]">Buat Kupon Promo</h3>
                  <button
                    onClick={() => setShowAddDiscountModal(false)}
                    aria-label="Tutup modal kupon"
                    className="w-9 h-9 rounded-xl text-[#8692A3] hover:text-[#1D2129] hover:bg-[#ECEFF4] flex items-center justify-center"
                  >
                    <X size={18} />
                  </button>
                </div>
                <form onSubmit={handleCreateDiscount} className="space-y-3 text-xs">
                  <input
                    type="text"
                    required
                    placeholder="Kode Kupon (mis. SECOND100K)"
                    value={kodeDiskon}
                    onChange={(e) => setKodeDiskon(e.target.value)}
                    className="tc-input uppercase"
                  />
                  <input
                    type="text"
                    placeholder="Nama Promo"
                    value={namaDiskon}
                    onChange={(e) => setNamaDiskon(e.target.value)}
                    className="tc-input"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <AppleSelect
                      value={tipeDiskon}
                      onChange={setTipeDiskon}
                      options={[
                        { value: 'persen', label: 'Persen (%)' },
                        { value: 'nominal', label: 'Nominal (Rp)' },
                      ]}
                    />
                    <input
                      type="number"
                      required
                      min={1}
                      placeholder="Nilai (10 / 50000)"
                      value={nilaiDiskon}
                      onChange={(e) => setNilaiDiskon(e.target.value)}
                      className="tc-input"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="number"
                      min={0}
                      placeholder="Min. Belanja"
                      value={minBelanja}
                      onChange={(e) => setMinBelanja(e.target.value)}
                      className="tc-input"
                    />
                    <input
                      type="number"
                      min={1}
                      placeholder="Kuota"
                      value={kuotaDiskon}
                      onChange={(e) => setKuotaDiskon(e.target.value)}
                      className="tc-input"
                    />
                  </div>
                  <button type="submit" disabled={submittingDiscount} className="tc-btn-primary w-full">
                    {submittingDiscount ? 'Menyimpan...' : 'Aktifkan Kupon'}
                  </button>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* MODAL: ADD USER */}
        <AnimatePresence>
          {showAddUserModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setShowAddUserModal(false)}
                className="absolute inset-0 bg-black/35 backdrop-blur-md"
              />
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="relative bg-white rounded-[24px] max-w-md w-full p-6 shadow-tc-lift z-10 space-y-4 ring-1 ring-black/[0.06]"
              >
                <div className="flex items-center justify-between border-b border-[#ECEFF4] pb-3">
                  <h3 className="font-display text-lg font-bold text-[#1D2129]">Tambah Pengguna Baru</h3>
                  <button
                    onClick={() => setShowAddUserModal(false)}
                    aria-label="Tutup modal pengguna"
                    className="w-9 h-9 rounded-xl text-[#8692A3] hover:text-[#1D2129] hover:bg-[#ECEFF4] flex items-center justify-center"
                  >
                    <X size={18} />
                  </button>
                </div>

                {userFormError && (
                  <div className="p-3 rounded-xl bg-rose-50 text-rose-700 text-xs">{userFormError}</div>
                )}

                <form onSubmit={handleCreateUser} className="space-y-3 text-xs">
                  <input
                    type="text"
                    required
                    placeholder="Nama Lengkap *"
                    value={newUserName}
                    onChange={(e) => setNewUserName(e.target.value)}
                    className="tc-input"
                  />
                  <input
                    type="email"
                    required
                    placeholder="Email *"
                    value={newUserEmail}
                    onChange={(e) => setNewUserEmail(e.target.value)}
                    className="tc-input"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="Password (min. 6 karakter) *"
                    value={newUserPass}
                    onChange={(e) => setNewUserPass(e.target.value)}
                    className="tc-input"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="tel"
                      placeholder="No. WhatsApp"
                      value={newUserPhone}
                      onChange={(e) => setNewUserPhone(e.target.value)}
                      className="tc-input"
                    />
                    <AppleSelect
                      value={newUserRole}
                      onChange={setNewUserRole}
                      options={[
                        { value: 'buyer', label: 'Role: Buyer' },
                        { value: 'admin', label: 'Role: Admin' },
                      ]}
                    />
                  </div>
                  <button type="submit" className="tc-btn-primary w-full">
                    Simpan Pengguna
                  </button>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
    </div>
  );
}
