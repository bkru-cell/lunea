'use client';

import React, { useEffect, useState } from 'react';
import { CityAutocomplete } from './CityAutocomplete';

interface PersonDataFieldsProps {
  name: string;
  onNameChange: (v: string) => void;
  nameLabel?: string;
  namePlaceholder?: string;
  birthDate: string;
  onBirthDateChange: (v: string) => void;
  birthTime: string;
  onBirthTimeChange: (v: string) => void;
  birthCity: string;
  onBirthCityChange: (v: string) => void;
  cityPlaceholder?: string;
  requiredName?: boolean;
  requiredDate?: boolean;
  requiredCity?: boolean;
  disabled?: boolean;
  compact?: boolean;
}

export default function PersonDataFields({
  name,
  onNameChange,
  nameLabel = 'Имя',
  namePlaceholder = 'Например, Алина',
  birthDate,
  onBirthDateChange,
  birthTime,
  onBirthTimeChange,
  birthCity,
  onBirthCityChange,
  cityPlaceholder = 'Например, Минск',
  requiredName = false,
  requiredDate = false,
  requiredCity = false,
  disabled = false,
  compact = false,
}: PersonDataFieldsProps) {
  const [unknownTime, setUnknownTime] = useState(false);

  useEffect(() => {
    if (birthTime && unknownTime) {
      setUnknownTime(false);
    }
  }, [birthTime, unknownTime]);

  const toggleUnknownTime = () => {
    if (disabled) return;
    const next = !unknownTime;
    setUnknownTime(next);
    if (next) {
      onBirthTimeChange('');
    }
  };

  const pillBase =
    'w-full min-w-0 h-[44px] rounded-full bg-[#0B0D1E] border border-[#E6C27A]/25 px-4 text-sm text-[#F7F5F0] placeholder:text-[#9DA3C2]/50 focus:outline-none focus:border-[#E6C27A] disabled:opacity-60 transition-colors';

  return (
    <div className={compact ? 'space-y-3' : 'space-y-3.5'}>
      {/* 1. Имя — длинный овал на всю ширину */}
      <div>
        <label className="block text-xs text-[#9DA3C2] mb-1.5 pl-3">
          {nameLabel}{' '}
          {requiredName && (
            <span className="text-[#E6C27A] font-semibold">*</span>
          )}
        </label>
        <input
          type="text"
          required={requiredName}
          disabled={disabled}
          value={name}
          onChange={(e) => onNameChange(e.target.value)}
          placeholder={namePlaceholder}
          className={pillBase}
        />
      </div>

      {/* 2. Дата рождения + Точное время — два равных овала 50/50 */}
      <div className="space-y-2">
        <div className="grid grid-cols-2 gap-2.5">
          <div className="min-w-0">
            <label className="block text-xs text-[#9DA3C2] mb-1.5 pl-3 truncate">
              Дата рождения{' '}
              {requiredDate && (
                <span className="text-[#E6C27A] font-semibold">*</span>
              )}
            </label>
            <div className="relative flex items-center h-[44px] rounded-full bg-[#0B0D1E] border border-[#E6C27A]/25 focus-within:border-[#E6C27A] px-3">
              <input
                type="date"
                required={requiredDate}
                disabled={disabled}
                value={birthDate}
                onChange={(e) => onBirthDateChange(e.target.value)}
                className="lunea-ios-picker w-full min-w-0 bg-transparent text-xs text-[#F7F5F0] text-center focus:outline-none disabled:opacity-60"
              />
            </div>
          </div>

          <div className="min-w-0">
            <div className="flex items-center justify-between mb-1.5 px-2">
              <label className="text-xs text-[#9DA3C2] truncate">
                Точное время
              </label>
              <button
                type="button"
                disabled={disabled}
                onClick={toggleUnknownTime}
                className={`text-[10px] px-2 py-0.5 rounded-full border transition-colors ${
                  unknownTime
                    ? 'bg-[#E6C27A]/20 border-[#E6C27A]/60 text-[#E6C27A]'
                    : 'bg-transparent border-white/15 text-[#9DA3C2] hover:text-[#F7F5F0]'
                }`}
              >
                Не знаю
              </button>
            </div>
            <div
              className={`relative flex items-center h-[44px] rounded-full bg-[#0B0D1E] border px-3 transition-colors ${
                unknownTime
                  ? 'border-white/10 opacity-60'
                  : 'border-[#E6C27A]/25 focus-within:border-[#E6C27A]'
              }`}
            >
              {!birthTime && (
                <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-[#9DA3C2]/55">
                  {unknownTime ? 'Не знаю' : 'Не указано'}
                </span>
              )}
              <input
                type="time"
                disabled={disabled || unknownTime}
                value={birthTime}
                onChange={(e) => onBirthTimeChange(e.target.value)}
                className={`lunea-ios-picker w-full min-w-0 bg-transparent text-xs text-center focus:outline-none disabled:opacity-60 ${
                  birthTime ? 'text-[#F7F5F0]' : 'text-transparent'
                }`}
              />
            </div>
          </div>
        </div>

        {unknownTime && (
          <p className="text-[11px] leading-snug text-[#E6C27A]/85 bg-[#E6C27A]/10 border border-[#E6C27A]/20 rounded-xl px-3 py-2">
            Без точного времени расчёт будет чуть менее точным — Асцендент и сетка домов не учитываются.
          </p>
        )}
      </div>

      {/* 3. Страна и город — автодополнение с регионом и координатами */}
      <div>
        <label className="block text-xs text-[#9DA3C2] mb-1.5 pl-3">
          Страна и город{' '}
          {requiredCity ? (
            <span className="text-[#E6C27A] font-semibold">*</span>
          ) : (
            <span className="opacity-60">(опц.)</span>
          )}
        </label>
        <CityAutocomplete
          required={requiredCity}
          disabled={disabled}
          value={birthCity}
          onChange={onBirthCityChange}
          placeholder={cityPlaceholder}
          className={pillBase}
        />
      </div>
    </div>
  );
}