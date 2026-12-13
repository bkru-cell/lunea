'use client';

import { useEffect, useRef, useState } from 'react';

type GeoOption = {
  label: string;
  value: string;
};

type CityAutocompleteProps = {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  required?: boolean;
  disabled?: boolean;
};

export function CityAutocomplete({
  value,
  onChange,
  placeholder = 'Начните вводить город или деревню...',
  className = '',
  required = false,
  disabled = false,
}: CityAutocompleteProps) {
  const [options, setOptions] = useState<GeoOption[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const skipNextFetch = useRef(false);

  useEffect(() => {
    const onDocClick = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('touchstart', onDocClick);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('touchstart', onDocClick);
    };
  }, []);

  useEffect(() => {
    if (skipNextFetch.current) {
      skipNextFetch.current = false;
      return;
    }

    const q = value.trim();
    if (q.length < 2) {
      setOptions([]);
      return;
    }

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/geo/search?q=${encodeURIComponent(q)}`);
        const data = (await res.json()) as { results?: GeoOption[] };
        setOptions(data.results ?? []);
        setOpen(true);
      } catch {
        setOptions([]);
      } finally {
        setLoading(false);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [value]);

  return (
    <div ref={containerRef} className="relative w-full">
      <input
        type="text"
        required={required}
        disabled={disabled}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => {
          if (options.length > 0) setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            setOpen(false);
            e.currentTarget.blur();
          }
        }}
        placeholder={placeholder}
        autoComplete="off"
        className={className}
      />

      {open && (loading || options.length > 0) && (
        <div className="absolute left-0 right-0 z-50 mt-1.5 max-h-56 overflow-y-auto rounded-2xl border border-[#E6C27A]/25 bg-[#121428] shadow-2xl">
          {loading && options.length === 0 ? (
            <div className="px-4 py-2.5 text-sm text-[#9DA3C2]">Поиск места...</div>
          ) : (
            options.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  skipNextFetch.current = true;
                  onChange(opt.value);
                  setOpen(false);
                }}
                className="block w-full border-b border-white/5 px-4 py-2.5 text-left text-sm text-[#F7F5F0] transition active:bg-white/15 hover:bg-white/10 last:border-b-0"
              >
                {opt.label}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}