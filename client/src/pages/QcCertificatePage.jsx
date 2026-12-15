import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { ArrowLeft, CheckCircle2, Printer, ShieldCheck } from 'lucide-react';
import { getQcBySerial } from '../data/qcCertificates';

export default function QcCertificatePage({ serial, onBack }) {
  const cert = getQcBySerial(serial || 'TC-QC-X1C9-001');
  const [qrUrl, setQrUrl] = useState('');

  useEffect(() => {
    let active = true;
    const publicOrigin = /localhost|127\.0\.0\.1/i.test(window.location.origin)
      ? 'https://techcare.lippsrv.my.id'
      : window.location.origin;
    const verifyUrl = `${publicOrigin}/qc/${encodeURIComponent(cert.serial)}`;
    QRCode.toDataURL(verifyUrl, { width: 160, margin: 1 })
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [cert.serial]);

  return (
    <div className="min-h-screen bg-[#F5F5F7] py-8 px-4 sm:px-6 pb-24 print:min-h-0 print:bg-white print:p-0">
      <div className="max-w-3xl mx-auto space-y-5 print:space-y-3">
        <div className="flex items-center justify-between gap-3 print:hidden">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-[14px] font-medium text-[#0071E3] hover:underline cursor-pointer"
          >
            <ArrowLeft size={16} />
            <span>Kembali</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const prevTitle = document.title;
              document.title = `Sertifikat-QC-${cert.serial}`;
              window.print();
              setTimeout(() => {
                document.title = prevTitle;
              }, 800);
            }}
            className="h-[38px] px-4 rounded-[980px] bg-[#0071E3] hover:bg-[#0077ED] text-white text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Printer size={14} />
            <span>Cetak / Simpan PDF</span>
          </button>
        </div>

        <div className="bg-white rounded-[24px] p-6 sm:p-8 shadow-[0_1px_4px_rgba(0,0,0,0.06)] ring-1 ring-black/[0.05] space-y-6 print:shadow-none print:ring-0 print:p-2 print:space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[#E5E5EA] pb-6 print:flex-row print:pb-3 print:gap-3">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#1D7F3E] bg-[#34C759]/15 px-3 py-1 rounded-full">
                <ShieldCheck size={14} />
                <span>TERVERIFIKASI 32 TITIK QC</span>
              </div>
              <h1 className="text-[22px] sm:text-[26px] font-semibold tracking-[-0.02em] text-[#1D1D1F]">
                {cert.productName}
              </h1>
              <p className="text-[13px] text-[#6E6E73]">
                No. Seri: <strong className="text-[#1D1D1F] font-mono">{cert.serial}</strong> · {cert.grade}
              </p>
            </div>
            {qrUrl && (
              <div className="flex flex-col items-center shrink-0 bg-[#F5F5F7] p-2.5 rounded-2xl">
                <img src={qrUrl} alt={`QR Verifikasi ${cert.serial}`} className="w-24 h-24 rounded-lg" />
                <span className="text-[10px] text-[#6E6E73] mt-1 font-medium">Scan Verifikasi</span>
                <span className="text-[9px] text-[#86868B] font-mono">/qc/{cert.serial}</span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 print:grid-cols-4 print:gap-2">
            <div className="p-3.5 rounded-2xl bg-[#F5F5F7]">
              <span className="text-[11px] text-[#6E6E73] block">Battery Health</span>
              <span className="text-[15px] font-semibold text-[#1D1D1F]">{cert.batteryHealth}</span>
            </div>
            <div className="p-3.5 rounded-2xl bg-[#F5F5F7]">
              <span className="text-[11px] text-[#6E6E73] block">SSD SMART</span>
              <span className="text-[13px] font-semibold text-[#1D1D1F]">{cert.smartStatus}</span>
            </div>
            <div className="p-3.5 rounded-2xl bg-[#F5F5F7]">
              <span className="text-[11px] text-[#6E6E73] block">Tanggal Uji</span>
              <span className="text-[14px] font-semibold text-[#1D1D1F] tabular-nums">{cert.testedAt}</span>
            </div>
            <div className="p-3.5 rounded-2xl bg-[#F5F5F7]">
              <span className="text-[11px] text-[#6E6E73] block">Teknisi QC</span>
              <span className="text-[12px] font-semibold text-[#1D1D1F]">{cert.technician}</span>
            </div>
          </div>

          <div>
            <h2 className="text-[15px] font-semibold text-[#1D1D1F] mb-3">
              Checklist 32 Titik Pemeriksaan
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 print:grid-cols-2 print:gap-1.5">
              {cert.points.map((pt) => (
                <div
                  key={pt.id}
                  className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#F5F5F7]/70 text-[12px] print:px-2.5 print:py-1 print:text-[10.5px]"
                >
                  <span className="text-[#1D1D1F] truncate">
                    <strong className="text-[#6E6E73] mr-1.5 tabular-nums">{String(pt.id).padStart(2, '0')}.</strong>
                    {pt.label}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[#1D7F3E] font-semibold shrink-0">
                    <CheckCircle2 size={13} />
                    <span>{pt.status}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
