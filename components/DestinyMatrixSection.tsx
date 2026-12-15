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
  'Собираю ключевые энергии и предназначения...',
  'Расшифровываю все 6 глав матрицы...',
];

export default function DestinyMatrixSection({
  user,
  onUserUpdate,
  onOpenPaywall,
  onDiscussInChat,
}: DestinyMatrixSectionProps) {
  const [mode, setMode] = useState<'self' | 'other' | 'pair'>('self');
  const [selfName, setSelfName] = useState(user.display_name || user.first_name || '');
  const [selfDate, setSelfDate] = useState(user.birth_date || '');
  const [otherName, setOtherName] = useState('');
  const [otherDate, setOtherDate] = useState('');
  const [partnerName, setPartnerName] = useState('');
  const [partnerDate, setPartnerDate] = useState('');

  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0);
  const [error, setError] = useState('');
  const [selfResult, setSelfResult] = useState<DestinyMatrixResult | null>(null);
  const [otherResult, setOtherResult] = useState<DestinyMatrixResult | null>(null);
  const [pairResult, setPairResult] = useState<DestinyMatrixResult | null>(null);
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

  const activeResult =
    mode === 'self' ? selfResult : mode === 'other' ? otherResult : pairResult;

  const handleCalculate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const isPair = mode === 'pair';
    const isSelf = mode === 'self';

    const targetName =
      mode === 'other'
        ? otherName.trim()
        : selfName.trim() || user.display_name || user.first_name || 'Ты';
    const targetDate = mode === 'other' ? otherDate : selfDate;

    if (mode === 'other' && !targetName) {
      setError('Укажи имя человека');
      return;
    }
    if (!targetDate) {
      setError('Укажи дату рождения');
      return;
    }
    if (isPair && !partnerDate) {
      setError('Укажи дату рождения партнёра');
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
          mode,
          isSelf,
          name: targetName,
          birthDate: targetDate,
          partnerName: isPair ? partnerName.trim() || 'Партнёр' : undefined,
          partnerBirthDate: isPair ? partnerDate : undefined,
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
        if (mode === 'self') setSelfResult(data.result);
        else if (mode === 'other') setOtherResult(data.result);
        else setPairResult(data.result);

        if (!data?.cached) {
          const hasActiveSub =
            ['week', 'month', 'year'].includes(String(user.plan_code || '')) &&
            Boolean(user.subscription_expires_at) &&
            new Date(user.subscription_expires_at!).getTime() > Date.now();
          if (!hasActiveSub && !user.is_admin) {
            const freeLeft = Number(user.free_deep_readings_left || 0);
            const paidLeft = Number(user.paid_deep_readings_left || 0);
            onUserUpdate?.({
              ...user,
              free_deep_readings_left: freeLeft > 0 ? freeLeft - 1 : freeLeft,
              paid_deep_readings_left:
                freeLeft > 0 ? paidLeft : Math.max(0, paidLeft - 1),
            });
          }
        }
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
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#0B0D1E] border border-white/10">
          {[
            { id: 'self' as const, label: 'Моя' },
            { id: 'other' as const, label: 'Другой' },
            { id: 'pair' as const, label: 'Совместимость' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              disabled={loading}
              onClick={() => {
                setMode(tab.id);
                setError('');
              }}
              className={`py-2 rounded-lg text-[11px] font-medium transition-all ${
                mode === tab.id
                  ? 'bg-[#E6C27A]/20 text-[#E6C27A] border border-[#E6C27A]/40'
                  : 'text-[#9DA3C2]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-xs text-[#9DA3C2] mb-1.5 pl-3">
              {mode === 'other' ? 'Имя' : mode === 'pair' ? 'Твоё имя' : 'Твоё имя'}{' '}
              <span className="text-[#E6C27A]">*</span>
            </label>
            <input
              type="text"
              required
              disabled={loading}
              value={mode === 'other' ? otherName : selfName}
              onChange={(e) =>
                mode === 'other' ? setOtherName(e.target.value) : setSelfName(e.target.value)
              }
              placeholder={mode === 'other' ? 'Имя человека' : 'Например, Аня'}
              className="w-full h-[44px] rounded-full bg-[#0B0D1E] border border-[#E6C27A]/25 px-4 text-sm text-[#F7F5F0] focus:outline-none focus:border-[#E6C27A]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#9DA3C2] mb-1.5 pl-3">
              {mode === 'pair' ? 'Твоя дата' : 'Дата рождения'}{' '}
              <span className="text-[#E6C27A]">*</span>
            </label>
            <div className="flex items-center h-[44px] rounded-full bg-[#0B0D1E] border border-[#E6C27A]/25 focus-within:border-[#E6C27A] px-3">
              <input
                type="date"
                required
                disabled={loading}
                value={mode === 'other' ? otherDate : selfDate}
                onChange={(e) =>
                  mode === 'other' ? setOtherDate(e.target.value) : setSelfDate(e.target.value)
                }
                className="lunea-ios-picker w-full bg-transparent text-xs text-[#F7F5F0] text-center focus:outline-none"
              />
            </div>
          </div>
        </div>

        {mode === 'pair' && (
          <div className="grid grid-cols-2 gap-2.5 pt-1 border-t border-white/10">
            <div>
              <label className="block text-xs text-[#9DA3C2] mb-1.5 pl-3">
                Имя партнёра
              </label>
              <input
                type="text"
                disabled={loading}
                value={partnerName}
                onChange={(e) => setPartnerName(e.target.value)}
                placeholder="Например, Артём"
                className="w-full h-[44px] rounded-full bg-[#0B0D1E] border border-[#E6C27A]/25 px-4 text-sm text-[#F7F5F0] focus:outline-none focus:border-[#E6C27A]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#9DA3C2] mb-1.5 pl-3">
                Дата партнёра <span className="text-[#E6C27A]">*</span>
              </label>
              <div className="flex items-center h-[44px] rounded-full bg-[#0B0D1E] border border-[#E6C27A]/25 focus-within:border-[#E6C27A] px-3">
                <input
                  type="date"
                  required
                  disabled={loading}
                  value={partnerDate}
                  onChange={(e) => setPartnerDate(e.target.value)}
                  className="lunea-ios-picker w-full bg-transparent text-xs text-[#F7F5F0] text-center focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}

        {error && <p className="text-xs text-[#D98A9C]">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3.5 rounded-2xl lunea-gold-btn text-xs disabled:opacity-50 flex items-center justify-center gap-2"
        >
          {loading ? (
            <>
              <span className="w-4 h-4 rounded-full border-2 border-[#0B0D1E]/30 border-t-[#0B0D1E] animate-spin" />
              <span>{mode === 'pair' ? 'Строю матрицу пары...' : 'Строю Матрицу судьбы...'}</span>
            </>
          ) : activeResult ? (
            mode === 'pair' ? 'Пересчитать совместимость ✨' : 'Пересчитать Матрицу ✨'
          ) : mode === 'pair' ? (
            'Рассчитать совместимость пары ✨'
          ) : (
            'Рассчитать Матрицу судьбы ✨'
          )}
        </button>
      </form>

      {loading && (
        <section className="lunea-card rounded-2xl p-5 text-center space-y-3 border border-[#E6C27A]/30">
          <div className="relative w-12 h-12 mx-auto flex items-center justify-center">
            <div className="absolute inset-0 rounded-full border-2 border-[#E6C27A]/20 border-t-[#E6C27A] animate-spin" />
            <span className="text-lg">{mode === 'pair' ? '💕' : '💎'}</span>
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
              {activeResult.is_pair ? 'Матрица совместимости: ' : 'Матрица судьбы: '}
              {activeResult.person_name}
            </h3>

            <DestinyMatrixWheel
              matrix={activeResult.matrix}
              personName={activeResult.person_name}
            />

            <p className="text-sm text-[#F7F5F0] leading-relaxed">
              {activeResult.short_summary}
            </p>
          </div>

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
                      {!activeResult.is_pair &&
                        chapter.id === 'health' &&
                        activeResult.matrix?.chakras?.length > 0 && (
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
                                <p className="text-sm text-[#F7F5F0] leading-relaxed whitespace-pre-line">
                                  {(item.content ||
                                    (item as unknown as { text?: string; description?: string }).text ||
                                    (item as unknown as { text?: string; description?: string }).description ||
                                    'Пересчитай матрицу ещё раз — загрузится полный разбор этого пункта по вашим энергиям.').trim()}
                                </p>
                                {onDiscussInChat && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const prompt = [
                                        `Дополни, пожалуйста, подробнее пункт «${item.title}» по ${
                                          activeResult.is_pair ? 'матрице совместимости' : 'матрице судьбы'
                                        } (${activeResult.person_name}, ${activeResult.birth_date}).`,
                                        `Цифры в этой зоне: ${item.numbers}.`,
                                        `Краткий разбор: ${(item.content || "").slice(0, 350)}`,
                                        'Объясни простым языком, как эти энергии проявляются в реальной жизни и как вывести их в плюс.',
                                      ].join('\n');
                                      onDiscussInChat(prompt);
                                    }}
                                    className="w-full py-2 px-3 rounded-xl bg-[#E6C27A]/12 border border-[#E6C27A]/35 text-[11px] text-[#E6C27A] hover:border-[#E6C27A] transition-colors text-center"
                                  >
                                    {activeResult.is_pair
                                      ? '💬 Подружка дополнит по вашей матрице →'
                                      : '💬 Подружка дополнит по твоей матрице →'}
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