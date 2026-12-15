import { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check } from 'lucide-react';

export default function AppleSelect({
  value,
  onChange,
  options = [],
  placeholder = 'Pilih...',
  className = '',
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  const normalized = options.map((opt) =>
    typeof opt === 'string' ? { value: opt, label: opt } : opt
  );

  const selected = normalized.find((opt) => String(opt.value) === String(value));

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    if (open) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('touchstart', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [open]);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full flex items-center justify-between gap-2.5 pl-4 pr-3.5 py-2.5 min-h-[42px] rounded-2xl bg-[#f2f2f7] text-[14px] leading-snug text-neutral-900 font-normal text-left transition-colors hover:bg-[#e8e8ed] focus:outline-none focus:ring-2 focus:ring-[#0071e3]/30"
      >
        <span className={selected ? 'truncate text-neutral-900' : 'truncate text-neutral-400'}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown
          size={15}
          strokeWidth={2}
          className={`shrink-0 text-neutral-500 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div className="absolute left-0 right-0 mt-1.5 z-50 max-h-60 overflow-y-auto rounded-2xl bg-white/95 backdrop-blur-xl border border-black/10 shadow-xl py-1.5">
          {normalized.map((opt) => {
            const isSelected = String(opt.value) === String(value);
            return (
              <button
                key={String(opt.value)}
                type="button"
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-4 py-2.5 text-[14px] text-left transition-colors ${
                  isSelected
                    ? 'bg-[#0071e3]/10 text-[#0071e3] font-medium'
                    : 'text-neutral-800 hover:bg-neutral-100/80'
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {isSelected && <Check size={15} className="shrink-0 text-[#0071e3]" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
