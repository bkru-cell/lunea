'use client';

import React, { useState } from 'react';
import { UserMemory, UserProfile } from '@/types/lunea';

interface ProfileScreenProps {
  user: UserProfile;
  memory: UserMemory | null;
  onUserUpdate: (u: UserProfile) => void;
  onMemoryUpdate: (m: UserMemory) => void;
  onOpenPricing: () => void;
  onOpenAdmin?: () => void;
}

export default function ProfileScreen({
  user,
  memory,
  onUserUpdate,
  onMemoryUpdate,
  onOpenPricing,
  onOpenAdmin,
}: ProfileScreenProps) {
  const [copiedRef, setCopiedRef] = useState(false);
  const [busy, setBusy] = useState(false);

  const safeMemory: UserMemory | null = memory ?? null;
  const rawFacts: unknown[] = Array.isArray(safeMemory?.facts)
    ? (safeMemory?.facts as unknown[])
    : [];

  const facts: string[] = rawFacts
    .map((item: unknown): string => {
      if (typeof item === 'string') return item;
      if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        const candidate =
          obj.fact ?? obj.text ?? obj.content ?? obj.value ?? obj.title;
        if (typeof candidate === 'string') return candidate;
      }
      return '';
    })
    .filter((s: string): boolean => s.trim().length > 0);

  const rawTarot: unknown[] = Array.isArray(safeMemory?.recent_tarot)
    ? (safeMemory?.recent_tarot as unknown[])
    : [];

  const recentTarot: Array<{ card_name: string }> = rawTarot
    .filter(
      (item: unknown): item is Record<string, unknown> =>
        Boolean(item && typeof item === 'object')
    )
    .map((item) => ({
      card_name: typeof item.card_name === 'string' ? item.card_name : 'Карта',
    }));

  const refCode = user.referral_code || 'LUNPREVIEW';
  const refLink = `https://t.me/lunea_ai_bot?startapp=${refCode}`;

  const handleCopyRef = async () => {
    await navigator.clipboard?.writeText(refLink).catch(() => {});
    setCopiedRef(true);
    setTimeout(() => setCopiedRef(false), 2000);
  };

  const handleDeleteFact = async (idx: number) => {
    setBusy(true);
    try {
      const res = await fetch('/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          user,
          memory: safeMemory,
          action: 'delete_fact',
          factIndex: idx,
        }),
      });
      const data = await res.json();
      if (data?.memory) onMemoryUpdate(data.memory);
    } finally {
      setBusy(false);
    }
  };

  const handleClearMemory = async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          user,
          memory: safeMemory,
          action: 'clear_memory',
        }),
      });
      const data = await res.json();
      if (data?.memory) onMemoryUpdate(data.memory);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleNotif = async (type: 'morning' | 'evening') => {
    const nextMorning =
      type === 'morning'
        ? !(user.push_morning_enabled ?? true)
        : user.push_morning_enabled ?? true;
    const nextEvening =
      type === 'evening'
        ? !(user.push_evening_enabled ?? true)
        : user.push_evening_enabled ?? true;

    setBusy(true);
    try {
      const res = await fetch('/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          user,
          action: 'toggle_notifications',
          pushMorningEnabled: nextMorning,
          pushEveningEnabled: nextEvening,
        }),
      });
      const data = await res.json();
      if (data?.user) onUserUpdate(data.user);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Профиль и тариф */}
      <section className="lunea-card rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#F7F5F0]">
              {user.display_name || user.first_name || 'Алина'}
            </h2>
            <p className="text-xs text-[#9DA3C2]">
              {safeMemory?.astro_summary?.sun || 'Знак не указан'}
              {user.birth_date ? ` · ${user.birth_date}` : ''}
            </p>
          </div>
          <span className="text-xs px-3 py-1 rounded-full bg-[#E6C27A]/15 border border-[#E6C27A]/40 text-[#E6C27A] font-medium">
            Тариф: {user.plan_code.toUpperCase()}
          </span>
        </div>

        <div className="flex items-center justify-between text-xs text-[#9DA3C2] pt-1 border-t border-white/10">
          <span>
            Глубоких разборов:{' '}
            {user.free_deep_readings_left + user.paid_deep_readings_left}
          </span>
          <button
            type="button"
            onClick={onOpenPricing}
            className="px-3.5 py-2 rounded-xl lunea-gold-btn text-xs"
          >
            Тарифы и SOS ✨
          </button>
        </div>
      </section>

      {/* Уведомления */}
      <section className="lunea-card rounded-2xl p-4 space-y-3">
        <h3 className="text-sm font-semibold text-[#F7F5F0]">Уведомления</h3>
        <div className="flex items-center justify-between text-xs">
          <span className="text-[#9DA3C2]">Утренний ритм и Карта дня</span>
          <button
            type="button"
            disabled={busy}
            onClick={() => handleToggleNotif('morning')}
            className={`px-3 py-1 rounded-full border ${
              user.push_morning_enabled ?? true
                ? 'bg-[#E6C27A]/20 border-[#E6C27A] text-[#E6C27A]'
                : 'bg-[#0B0D1E] border-white/15 text-[#9DA3C2]'
            }`}
          >
            {user.push_morning_enabled ?? true ? 'Вкл' : 'Выкл'}
          </button>
        </div>

        <div className="flex items-center justify-between text-xs">
          <span className="text-[#9DA3C2]">Вечерняя бережная сверка</span>
          <button
            type="button"
            disabled={busy}
            onClick={() => handleToggleNotif('evening')}
            className={`px-3 py-1 rounded-full border ${
              user.push_evening_enabled ?? true
                ? 'bg-[#E6C27A]/20 border-[#E6C27A] text-[#E6C27A]'
                : 'bg-[#0B0D1E] border-white/15 text-[#9DA3C2]'
            }`}
          >
            {user.push_evening_enabled ?? true ? 'Вкл' : 'Выкл'}
          </button>
        </div>
      </section>

      {/* Реферальная ссылка */}
      <section className="lunea-card rounded-2xl p-4 space-y-2.5">
        <h3 className="text-sm font-semibold text-[#F7F5F0]">
          Пригласи подругу
        </h3>
        <p className="text-xs text-[#9DA3C2]">
          Поделись ссылкой — когда подруга зайдёт и пройдёт онбординг, обе
          получите бонус к разборам.
        </p>
        <div className="flex items-center gap-2">
          <input
            type="text"
            readOnly
            value={refLink}
            className="flex-1 rounded-xl bg-[#0B0D1E] border border-white/10 px-3 py-2 text-[11px] text-[#F7F5F0]"
          />
          <button
            type="button"
            onClick={handleCopyRef}
            className="px-3 py-2 rounded-xl bg-[#E6C27A]/15 border border-[#E6C27A]/40 text-xs text-[#E6C27A]"
          >
            {copiedRef ? 'Скопировано ✓' : 'Копировать'}
          </button>
        </div>
      </section>

      {/* Управление памятью */}
      <section className="lunea-card rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#F7F5F0]">Память LUNÉA</h3>
          {facts.length > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={handleClearMemory}
              className="text-[11px] text-[#D98A9C] underline"
            >
              Очистить память
            </button>
          )}
        </div>

        {facts.length === 0 ? (
          <p className="text-xs text-[#9DA3C2]">
            Пока заметок нет — LUNÉA бережно запоминает важные детали по мере
            общения в чате и раскладов.
          </p>
        ) : (
          <div className="space-y-2">
            {facts.map((fact, idx) => (
              <div
                key={`${idx}-${fact.slice(0, 12)}`}
                className="flex items-center justify-between gap-2 rounded-xl bg-[#0B0D1E]/80 border border-white/10 px-3 py-2 text-xs"
              >
                <span className="text-[#F7F5F0] leading-snug">{fact}</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDeleteFact(idx)}
                  className="text-[11px] text-[#9DA3C2] hover:text-[#D98A9C] shrink-0"
                >
                  Удалить
                </button>
              </div>
            ))}
          </div>
        )}

        {recentTarot.length > 0 && (
          <div className="pt-2 border-t border-white/10">
            <p className="text-[11px] text-[#9DA3C2] mb-1.5">Недавние карты:</p>
            <div className="flex flex-wrap gap-1.5">
              {recentTarot.slice(0, 6).map((t, i) => (
                <span
                  key={`${t.card_name}-${i}`}
                  className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#E6C27A]/10 text-[#E6C27A] border border-[#E6C27A]/25"
                >
                  {t.card_name}
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      {user.is_admin && onOpenAdmin && (
        <button
          type="button"
          onClick={onOpenAdmin}
          className="w-full py-3 rounded-2xl border border-[#D98A9C]/40 bg-[#D98A9C]/10 text-xs font-medium text-[#D98A9C]"
        >
          Открыть CRM и рассылки админа →
        </button>
      )}
    </div>
  );
}