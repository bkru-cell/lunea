'use client';

import React, { useState } from 'react';
import { MainFocus, UserMemory, UserProfile } from '@/types/lunea';

interface OnboardingFlowProps {
  user: UserProfile;
  onComplete: (user: UserProfile, memory: UserMemory) => void;
}

const FOCUS_OPTIONS: Array<{
  id: MainFocus;
  label: string;
  desc: string;
  emoji: string;
}> = [
  {
    id: 'relationships',
    label: 'Отношения',
    desc: 'Разобраться в переписке, его чувствах или совместимости',
    emoji: '💫',
  },
  {
    id: 'anxiety',
    label: 'Тревога и напряжение',
    desc: 'Выдохнуть, снять накручивание и почувствовать опору',
    emoji: '🌙',
  },
  {
    id: 'choice',
    label: 'Сложный выбор',
    desc: 'Услышать интуицию в важном личном или рабочем шаге',
    emoji: '✨',
  },
  {
    id: 'curiosity',
    label: 'Любопытство и ритуал',
    desc: 'Карта дня, астро-фон и бережная подруга 24/7',
    emoji: '🔮',
  },
];

export default function OnboardingFlow({
  user,
  onComplete,
}: OnboardingFlowProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [displayName, setDisplayName] = useState(
    user.display_name || user.first_name || ''
  );
  const [birthDate, setBirthDate] = useState(user.birth_date || '1999-05-15');
  const [birthTime, setBirthTime] = useState(user.birth_time || '');
  const [birthCity, setBirthCity] = useState(user.birth_city || '');
  const [mainFocus, setMainFocus] = useState<MainFocus>('relationships');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const step1Valid =
    displayName.trim().length > 0 &&
    birthDate.trim().length > 0 &&
    birthCity.trim().length > 0;

  const handleFinish = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          displayName: displayName.trim(),
          birthDate,
          birthTime,
          birthCity: birthCity.trim(),
          mainFocus,
        }),
      });
      const data = await res.json();
      if (!res.ok)
        throw new Error(data.error || 'Не удалось сохранить профиль');
      onComplete(data.user, data.memory);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Ошибка сохранения');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen lunea-stars-bg flex flex-col justify-between px-5 py-8 max-w-md mx-auto">
      <div>
        <div className="flex items-center justify-between mb-6">
          <span className="text-xs tracking-[0.25em] uppercase text-[#E6C27A] font-semibold">
            LUNÉA AI
          </span>
          <div className="flex gap-1.5">
            {[1, 2, 3].map((s) => (
              <span
                key={s}
                className={`h-1.5 rounded-full transition-all ${
                  step >= s ? 'w-7 bg-[#E6C27A]' : 'w-3 bg-white/15'
                }`}
              />
            ))}
          </div>
        </div>

        {step === 1 && (
          <div className="space-y-5">
            <div>
              <h1 className="text-2xl font-semibold text-[#F7F5F0] leading-snug">
                Давай познакомимся поближе ✨
              </h1>
              <p className="text-sm text-[#9DA3C2] mt-2 leading-relaxed">
                Это займёт 30 секунд — так я смогу обращаться к тебе по имени и
                учитывать твой астро-профиль.
              </p>
            </div>

            <div className="lunea-card rounded-2xl p-4 space-y-4 overflow-hidden">
              <div>
                <label className="block text-xs text-[#9DA3C2] mb-1.5">
                  Как тебя называть?{' '}
                  <span className="text-[#E6C27A] font-semibold">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Например, Алина"
                  className="block w-full min-w-0 max-w-full rounded-xl bg-[#0B0D1E] border border-[#E6C27A]/25 px-3.5 h-[42px] text-sm text-[#F7F5F0] focus:outline-none focus:border-[#E6C27A]"
                />
              </div>

              <div>
                <label className="block text-xs text-[#9DA3C2] mb-1.5">
                  Дата рождения{' '}
                  <span className="text-[#E6C27A] font-semibold">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="block w-full min-w-0 max-w-full appearance-none rounded-xl bg-[#0B0D1E] border border-[#E6C27A]/25 px-3.5 h-[42px] text-sm text-[#F7F5F0] focus:outline-none focus:border-[#E6C27A]"
                />
              </div>

              <div>
                <label className="block text-xs text-[#9DA3C2] mb-1.5">
                  Город рождения{' '}
                  <span className="text-[#E6C27A] font-semibold">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={birthCity}
                  onChange={(e) => setBirthCity(e.target.value)}
                  placeholder="Например, Минск"
                  className="block w-full min-w-0 max-w-full rounded-xl bg-[#0B0D1E] border border-[#E6C27A]/25 px-3.5 h-[42px] text-sm text-[#F7F5F0] focus:outline-none focus:border-[#E6C27A]"
                />
              </div>

              <div>
                <label className="block text-xs text-[#9DA3C2] mb-1.5">
                  Время рождения{' '}
                  <span className="opacity-60">(необязательно)</span>
                </label>
                <input
                  type="time"
                  value={birthTime}
                  onChange={(e) => setBirthTime(e.target.value)}
                  className="block w-full min-w-0 max-w-full appearance-none rounded-xl bg-[#0B0D1E] border border-[#E6C27A]/20 px-3.5 h-[42px] text-sm text-[#F7F5F0] focus:outline-none focus:border-[#E6C27A]"
                />
              </div>

              <p className="text-[11px] text-[#9DA3C2]/80 pt-1">
                <span className="text-[#E6C27A]">*</span> — обязательные поля
                для точного астро-профиля
              </p>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <div>
              <h1 className="text-2xl font-semibold text-[#F7F5F0] leading-snug">
                Что сейчас волнует больше всего?
              </h1>
              <p className="text-sm text-[#9DA3C2] mt-2">
                Выбери главный фокус — я подстрою тон и первые подсказки под
                твоё состояние.
              </p>
            </div>

            <div className="space-y-3">
              {FOCUS_OPTIONS.map((item) => {
                const selected = mainFocus === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setMainFocus(item.id)}
                    className={`w-full text-left rounded-2xl p-4 border transition-all ${
                      selected
                        ? 'bg-[#1B2044] border-[#E6C27A] shadow-lg shadow-[#E6C27A]/10'
                        : 'lunea-card border-[#E6C27A]/15 opacity-85 hover:opacity-100'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-base text-[#F7F5F0]">
                        {item.emoji} {item.label}
                      </span>
                      <span
                        className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                          selected
                            ? 'border-[#E6C27A] bg-[#E6C27A]'
                            : 'border-white/30'
                        }`}
                      >
                        {selected && (
                          <span className="w-1.5 h-1.5 rounded-full bg-[#0B0D1E]" />
                        )}
                      </span>
                    </div>
                    <p className="text-xs text-[#9DA3C2] mt-1.5 leading-relaxed">
                      {item.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-5 text-center pt-4">
            <div className="w-20 h-20 mx-auto rounded-full bg-gradient-to-br from-[#E6C27A]/30 to-[#D98A9C]/20 border border-[#E6C27A]/50 flex items-center justify-center text-3xl shadow-lg shadow-[#E6C27A]/15">
              🎁
            </div>
            <div>
              <span className="inline-block text-xs uppercase tracking-widest text-[#E6C27A] mb-2">
                Приветственный подарок
              </span>
              <h1 className="text-2xl font-semibold text-[#F7F5F0]">
                1 глубокий разбор в подарок
              </h1>
              <p className="text-sm text-[#9DA3C2] mt-3 leading-relaxed">
                Используй его на то, что сейчас важнее всего: разбор скриншота
                переписки с 3 вариантами ответа, расклад Таро или совместимость
                с партнёром.
              </p>
            </div>

            <div className="lunea-card rounded-2xl p-4 text-left space-y-2 text-xs text-[#9DA3C2]">
              <div className="flex items-center gap-2 text-[#F7F5F0]">
                <span>✦</span>
                <span>
                  Ежедневная «Карта дня» и астро-фон — бесплатно каждый день
                </span>
              </div>
              <div className="flex items-center gap-2 text-[#F7F5F0]">
                <span>✦</span>
                <span>5 тёплых сообщений с AI-Подругой для знакомства</span>
              </div>
            </div>
          </div>
        )}

        {error && (
          <p className="mt-4 text-xs text-[#D98A9C] bg-[#D98A9C]/10 border border-[#D98A9C]/30 rounded-xl px-3 py-2">
            {error}
          </p>
        )}
      </div>

      <div className="pt-6 flex gap-3">
        {step > 1 && (
          <button
            type="button"
            onClick={() => setStep((prev) => (prev === 3 ? 2 : 1))}
            className="px-4 py-3.5 rounded-2xl border border-white/15 text-sm text-[#9DA3C2]"
          >
            Назад
          </button>
        )}

        {step < 3 ? (
          <button
            type="button"
            disabled={step === 1 && !step1Valid}
            onClick={() => setStep((prev) => (prev === 1 ? 2 : 3))}
            className="flex-1 py-3.5 rounded-2xl lunea-gold-btn text-sm disabled:opacity-40"
          >
            Продолжить
          </button>
        ) : (
          <button
            type="button"
            disabled={loading}
            onClick={handleFinish}
            className="flex-1 py-3.5 rounded-2xl lunea-gold-btn text-sm disabled:opacity-50"
          >
            {loading ? 'Открываем LUNÉA...' : 'Забрать подарок и войти ✨'}
          </button>
        )}
      </div>
    </div>
  );
}