import React, { useState, useEffect } from 'react';
import { ArrowLeft, Calendar, CheckCircle2, Search, Wrench } from 'lucide-react';
import AppleSelect from '../components/AppleSelect';
import { triggerHaptic } from '../utils/haptics';
import {
  SERVICE_TYPES,
  WORKSHOP_SLOTS,
  fetchBookedSlotsApi,
  createServiceBookingApi,
  trackServiceBookingApi,
  getBookings,
  isSlotTaken
} from '../utils/serviceBooking';

export default function ServiceBookingPage({ onBack }) {
  const [bookings, setBookings] = useState(() => getBookings());
  const [bookedSlots, setBookedSlots] = useState([]);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [device, setDevice] = useState('');
  const [serviceType, setServiceType] = useState(SERVICE_TYPES[0]);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [slot, setSlot] = useState(WORKSHOP_SLOTS[0]);
  const [error, setError] = useState('');
  const [createdTicket, setCreatedTicket] = useState(null);

  const [ticketQuery, setTicketQuery] = useState('');
  const [ticketResult, setTicketResult] = useState(null);
  const [ticketNotFound, setTicketNotFound] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchBookedSlotsApi(date).then((slots) => {
      if (!cancelled && Array.isArray(slots)) setBookedSlots(slots);
    });
    return () => {
      cancelled = true;
    };
  }, [date]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const res = await createServiceBookingApi({ name, phone, device, serviceType, date, slot });
    if (!res.success) {
      triggerHaptic('error');
      setError(res.error);
      return;
    }
    triggerHaptic('success');
    setCreatedTicket(res.data);
    setBookings(res.list || getBookings());
    setBookedSlots((prev) => (prev.includes(slot) ? prev : [...prev, slot]));
    setName('');
    setPhone('');
    setDevice('');
  };

  const handleCheckTicket = async (e) => {
    e.preventDefault();
    const found = await trackServiceBookingApi(ticketQuery);
    setTicketResult(found);
    setTicketNotFound(!found);
  };

  return (
    <div className="min-h-screen bg-[#F5F5F7] py-8 px-4 sm:px-6 pb-24">
      <div className="max-w-3xl mx-auto space-y-6">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-[14px] font-medium text-[#0071E3] hover:underline cursor-pointer"
        >
          <ArrowLeft size={16} />
          <span>Kembali</span>
        </button>

        <div className="bg-white rounded-[24px] p-6 sm:p-8 shadow-[0_1px_4px_rgba(0,0,0,0.06)] ring-1 ring-black/[0.05] space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#F5F5F7] flex items-center justify-center text-[#0071E3]">
              <Wrench size={20} />
            </div>
            <div>
              <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[#1D1D1F]">
                Booking Servis Workshop Depok
              </h1>
              <p className="text-[13px] text-[#6E6E73]">
                Pilih jadwal kedatangan tanpa antre. Slot terisi otomatis terkunci.
              </p>
            </div>
          </div>

          {createdTicket && (
            <div className="p-4 rounded-2xl bg-[#34C759]/10 text-[#1A7F37] text-[13px] flex items-start gap-2.5">
              <CheckCircle2 size={18} className="shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Booking berhasil! Nomor Tiket: {createdTicket.ticket}</p>
                <p className="text-[12px] mt-0.5">
                  {createdTicket.serviceType} · {createdTicket.date} pukul {createdTicket.slot} WIB
                </p>
              </div>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-2xl bg-[#FF3B30]/10 text-[#D70015] text-[13px] font-medium">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4 text-[14px]">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                placeholder="Nama Lengkap"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="tc-input"
              />
              <input
                type="tel"
                required
                placeholder="Nomor WhatsApp"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="tc-input"
              />
            </div>

            <input
              type="text"
              required
              placeholder="Perangkat (mis. Lenovo ThinkPad X1 Carbon Gen 9)"
              value={device}
              onChange={(e) => setDevice(e.target.value)}
              className="tc-input"
            />

            <div>
              <label className="block text-[12px] font-medium text-[#6E6E73] mb-1.5">Jenis Servis</label>
              <AppleSelect value={serviceType} onChange={setServiceType} options={SERVICE_TYPES} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[12px] font-medium text-[#6E6E73] mb-1.5">Tanggal</label>
                <div className="relative">
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="tc-input"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[12px] font-medium text-[#6E6E73] mb-1.5">Slot Jam Workshop</label>
                <AppleSelect
                  value={slot}
                  onChange={setSlot}
                  options={WORKSHOP_SLOTS.map((s) => {
                    const taken = bookedSlots.includes(s) || isSlotTaken(bookings, date, s);
                    return {
                      value: s,
                      label: taken ? `${s} WIB (Penuh)` : `${s} WIB`
                    };
                  })}
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full h-[46px] rounded-[980px] bg-[#0071E3] hover:bg-[#0077ED] text-white text-[14px] font-medium transition-colors cursor-pointer"
            >
              Buat Tiket Booking Servis
            </button>
          </form>
        </div>

        {/* Cek Status Tiket */}
        <div className="bg-white rounded-[24px] p-6 sm:p-8 shadow-[0_1px_4px_rgba(0,0,0,0.06)] ring-1 ring-black/[0.05] space-y-4">
          <h2 className="text-[17px] font-semibold text-[#1D1D1F] flex items-center gap-2">
            <Calendar size={17} className="text-[#0071E3]" />
            <span>Cek Status Tiket Servis</span>
          </h2>
          <form onSubmit={handleCheckTicket} className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              placeholder="Masukkan nomor tiket (mis. SRV-123456)"
              value={ticketQuery}
              onChange={(e) => setTicketQuery(e.target.value)}
              className="tc-input flex-1"
            />
            <button
              type="submit"
              className="h-[44px] px-5 rounded-[980px] bg-[#1D1D1F] text-white text-[13px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              <Search size={14} />
              <span>Cek Tiket</span>
            </button>
          </form>

          {ticketNotFound && (
            <p className="text-[13px] text-[#D70015]">Tiket tidak ditemukan.</p>
          )}

          {ticketResult && (
            <div className="p-4 rounded-2xl bg-[#F5F5F7] text-[13px] space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#1D1D1F]">{ticketResult.ticket}</span>
                <span className="px-2.5 py-0.5 rounded-full bg-[#0071E3]/10 text-[#0071E3] text-[12px] font-semibold">
                  {ticketResult.status}
                </span>
              </div>
              <p className="text-[#424245]">{ticketResult.device} · {ticketResult.serviceType}</p>
              <p className="text-[12px] text-[#6E6E73]">{ticketResult.date} pukul {ticketResult.slot} WIB</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
