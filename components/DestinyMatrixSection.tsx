'use client';

import React, { useEffect, useState } from 'react';
import { UserProfile } from '@/types/lunea';
import { DestinyMatrixResult } from '@/app/api/astro/matrix/route';
import DestinyMatrixWheel from './DestinyMatrixWheel';

interface DestinyMatrixSectionProps {
  user: UserProfile;
  onUserUpdate?: (u: UserProfile) => void;
  onOpenPaywall?: () => void;
  onDiscussInChat?: (prompt: string) => void;
}

const MATRIX_LOADING_STEPS = [
  'Считаю личный и родовой квадраты...',
  'Определяю кармический хвост и канал денег...',
  'Собираю карту здоровья по 7 чакрам...',
  'Расшифровываю все 6 глав матрицы...',
];

export default function DestinyMatrixSection({
  user,
  onUserUpdate,
  onOpenPaywall,
  onDiscussInChat,
}: DestinyMatrixSectionProps) {
  const [mode, setMode] = useState<'self' | 'other'>('self');
  const [selfName, setSelfName] = useState(user.display_name || user.first_name || '');
  const [selfDate, setSelfDate] = useState(user.birth_date || '');
  const [otherName, setOtherName] = useState('');
  const [otherDate, setOtherDate] = useState('');

  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0);
  const [error, setError] = useState('');
  const [selfResult, setSelfResult] = useState<DestinyMatrixResult | null>(null);
  const [otherResult, setOtherResult] = useState<DestinyMatrixResult | null>(null);
  const [openChapters, setOpenChapters] = useState<Record<string, boolean>>({});
  const [openItems, setOpenItems] = useState<Record<string, boolean>>({});

  useEffect(() => {
    fetch(`/api/astro/matrix?userId=${encodeURIComponent(user.id)}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (d?.result) setSelfResult(d.result);
      })
      .catch(() => {});
  }, [user.id]);

  useEffect(() => {
    if (!loading) {
      setLoadingStep(0);
      return;
    }
    const t = setInterval(() => {
      setLoadingStep((prev) => (prev + 1) % MATRIX_LOADING_STEPS.length);
    }, 3200);
    return () => clearInterval(t);
  }, [loading]);

  const activeResult = mode === 'self' ? selfResult : otherResult;

  const handleCalculate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const isSelf = mode === 'self';
    const targetName = isSelf
      ? selfName.trim() || user.display_name || user.first_name || 'Ты'
      : otherName.trim();
    const targetDate = isSelf ? selfDate : otherDate;

    if (!isSelf && !targetName) {
      setError('Укажи имя человека');
      return;
    }
    if (!targetDate) {
      setError('Укажи дату рождения');
      return;
    }

    setLoading(true);
    setOpenChapters({});
    setOpenItems({});

    try {
      const res = await fetch('/api/astro/matrix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          isSelf,
          name: targetName,
          birthDate: targetDate,
        }),
      });
      const data = await res.json();

      if (res.status === 402 || data?.limitReached) {
        onUserUpdate?.({ ...user, free_deep_readings_left: 0, paid_deep_readings_left: 0 });
        onOpenPaywall?.();
        setError(data?.error || 'Закончились разборы. Пополни баланс ✨');
        return;
      }

      if (!res.ok) {
        throw new Error(data?.error || 'Не удалось рассчитать матрицу');
      }

      if (data?.result) {
        if (isSelf) setSelfResult(data.result);
        else setOtherResult(data.result);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Ошибка расчёта');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <form onSubmit={handleCalculate} className="lunea-card rounded-2xl p-4 space-y-3">
        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#0B0D1E] border border-white/10">
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              setMode('self');
              setError('');
            }}
            className={`py-2 rounded-lg text-xs font-medium transition-all ${
              mode === 'self'
                ? 'bg-[#E6C27A]/20 text-[#E6C27A] border border-[#E6C27A]/40'
                : 'text-[#9DA3C2]'
            }`}
          >
            Моя матрица
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              setMode('other');
              setError('');
            }}
            className={`py-2 rounded-lg text-xs font-medium transition-all ${
              mode === 'other'
                ? 'bg-[#E6C27A]/20 text-[#E6C27A] border border-[#E6C27A]/40'
                : 'text-[#9DA3C2]'
            }`}
          >
            Другой человек
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-xs text-[#9DA3C2] mb-1.5 pl-3">
              {mode === 'self' ? 'Твоё имя' : 'Имя'} <span className="text-[#E6C27A]">*</span>
            </label>
            <input
              type="text"
              required
              disabled={loading}
              value={mode === 'self' ? selfName : otherName}
              onChange={(e) =>
                mode === 'self' ? setSelfName(e.target.value) : setOtherName(e.target.value)
              }
              placeholder={mode === 'self' ? 'Например, Аня' : 'Имя человека'}
              className="w-full h-[44px] rounded-full bg-[#0B0D1E] border border-[#E6C27A]/25 px-4 text-sm text-[#F7F5F0] focus:outline-none focus:border-[#E6C27A]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#9DA3C2] mb-1.5 pl-3">
              Дата рождения <span className="text-[#E6C27A]">*</span>
            </label>
            <div className="flex items-center h-[44px] rounded-full bg-[#0B0D1E] border border-[#E6C27A]/25 focus-within:border-[#E6C27A] px-3">
              <input
                type="date"
                required
                disabled={loading}
                value={mode === 'self' ? selfDate : otherDate}
                onChange={(e) =>
                  mode === 'self' ? setSelfDate(e.target.value) : setOtherDate(e.target.value)
                }
                className="lunea-ios-picker w-full bg-transparent text-xs text-[#F7F5F0] text-center focus:outline-none"
              />
            </div>
          </div>
        </div>

        {error && <p className="text-xs text-[#D98A9C]">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3.5 rounded-2xl lunea-gold-btn text-xs disabled:opacity-50 flex items-center justify-center gap-2"
        >
          {loading ? (
            <>
              <span className="w-4 h-4 rounded-full border-2 border-[#0B0D1E]/30 border-t-[#0B0D1E] animate-spin" />
              <span>Строю Матрицу судьбы...</span>
            </>
          ) : activeResult ? (
            'Пересчитать Матрицу ✨'
          ) : (
            'Рассчитать Матрицу судьбы ✨'
          )}
        </button>
      </form>

      {loading && (
        <section className="lunea-card rounded-2xl p-5 text-center space-y-3 border border-[#E6C27A]/30">
          <div className="relative w-12 h-12 mx-auto flex items-center justify-center">
            <div className="absolute inset-0 rounded-full border-2 border-[#E6C27A]/20 border-t-[#E6C27A] animate-spin" />
            <span className="text-lg">💎</span>
          </div>
          <p className="text-sm font-medium text-[#F7F5F0] animate-pulse">
            {MATRIX_LOADING_STEPS[loadingStep]}
          </p>
          <p className="text-xs text-[#9DA3C2]">Обычно 15–25 секунд</p>
        </section>
      )}

      {activeResult && !loading && (
        <section className="space-y-3">
          <div className="lunea-card rounded-2xl p-4 space-y-3">
            <h3 className="text-base font-semibold text-[#F7F5F0]">
              Матрица судьбы: {activeResult.person_name}
            </h3>

            <DestinyMatrixWheel
              matrix={activeResult.matrix}
              personName={activeResult.person_name}
            />

            <p className="text-sm text-[#F7F5F0] leading-relaxed">
              {activeResult.short_summary}
            </p>
          </div>

          {/* 6 глав со свёрнутыми подпунктами */}
          <div className="space-y-2.5">
            {activeResult.chapters.map((chapter) => {
              const isChapterOpen = Boolean(openChapters[chapter.id]);
              return (
                <div
                  key={chapter.id}
                  className="lunea-card rounded-2xl overflow-hidden border border-white/10"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setOpenChapters((prev) => ({ ...prev, [chapter.id]: !prev[chapter.id] }))
                    }
                    className="w-full p-4 flex items-center justify-between gap-3 text-left"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span className="text-lg leading-none mt-0.5">{chapter.emoji}</span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#F7F5F0]">{chapter.title}</p>
                        <p className="text-[11px] text-[#9DA3C2] mt-0.5">{chapter.subtitle}</p>
                      </div>
                    </div>
                    <span className="text-xs text-[#E6C27A] shrink-0">
                      {isChapterOpen ? '▲' : '▼'}
                    </span>
                  </button>

                  {isChapterOpen && (
                    <div className="px-3.5 pb-3.5 space-y-2 border-t border-white/10 pt-3">
                      {/* Таблица 7 чакр внутри главы Карта здоровья */}
                      {chapter.id === 'health' && activeResult.matrix?.chakras && (
                        <div className="rounded-xl bg-[#0B0D1E]/85 border border-white/10 overflow-hidden mb-2">
                          <div className="grid grid-cols-4 text-[10px] text-[#9DA3C2] px-2.5 py-2 border-b border-white/10 font-medium">
                            <span>Чакра</span>
                            <span className="text-center">Физика</span>
                            <span className="text-center">Энергия</span>
                            <span className="text-center">Эмоции</span>
                          </div>
                          {activeResult.matrix.chakras.map((row) => (
                            <div
                              key={row.number}
                              className="grid grid-cols-4 text-[11px] px-2.5 py-1.5 border-b border-white/5 items-center"
                            >
                              <span className="text-[#F7F5F0] truncate flex items-center gap-1.5">
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: row.color }}
                                />
                                {row.name}
                              </span>
                              <span className="text-center text-[#F7F5F0]">{row.physics}</span>
                              <span className="text-center text-[#F7F5F0]">{row.energy}</span>
                              <span className="text-center text-[#E6C27A] font-medium">
                                {row.emotions}
                              </span>
                            </div>
                          ))}
                          <div className="grid grid-cols-4 text-[11px] px-2.5 py-2 bg-[#E6C27A]/10 font-semibold">
                            <span className="text-[#E6C27A]">ИТОГО</span>
                            <span className="text-center text-[#F7F5F0]">
                              {activeResult.matrix.chakraTotal.physics}
                            </span>
                            <span className="text-center text-[#F7F5F0]">
                              {activeResult.matrix.chakraTotal.energy}
                            </span>
                            <span className="text-center text-[#E6C27A]">
                              {activeResult.matrix.chakraTotal.emotions}
                            </span>
                          </div>
                        </div>
                      )}

                      {chapter.items.map((item) => {
                        const key = `${chapter.id}:${item.id}`;
                        const isItemOpen = Boolean(openItems[key]);
                        return (
                          <div
                            key={key}
                            className="rounded-xl bg-[#0B0D1E]/70 border border-white/10 overflow-hidden"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setOpenItems((prev) => ({ ...prev, [key]: !prev[key] }))
                              }
                              className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-medium text-[#F7F5F0]">{item.title}</p>
                                {item.numbers && (
                                  <p className="text-[10px] text-[#E6C27A]/85 mt-0.5">
                                    Энергии: {item.numbers}
                                  </p>
                                )}
                              </div>
                              <span className="text-[10px] text-[#9DA3C2] shrink-0">
                                {isItemOpen ? 'Свернуть' : 'Открыть'}
                              </span>
                            </button>

                            {isItemOpen && (
                              <div className="px-3 pb-3 pt-1 space-y-2.5 border-t border-white/5">
                                <p className="text-xs text-[#F7F5F0]/90 leading-relaxed whitespace-pre-line">
                                  {item.content}
                                </p>
                                {onDiscussInChat && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const prompt = [
                                        `Дополни, пожалуйста, подробнее пункт «${item.title}» по матрице судьбы (${activeResult.person_name}, дата ${activeResult.birth_date}).`,
                                        `Цифры в этой зоне: ${item.numbers}.`,
                                        `Краткий разбор, который я уже прочитала: ${item.content.slice(0, 350)}`,
                                        'Объясни простым языком, как эти энергии проявляются в реальной жизни и как вывести их в плюс.',
                                      ].join('\n');
                                      onDiscussInChat(prompt);
                                    }}
                                    className="w-full py-2 px-3 rounded-xl bg-[#E6C27A]/12 border border-[#E6C27A]/35 text-[11px] text-[#E6C27A] hover:border-[#E6C27A] transition-colors text-center"
                                  >
                                    💬 Подружка дополнит по твоей матрице →
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}