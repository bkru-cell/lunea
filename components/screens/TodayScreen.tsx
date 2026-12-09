'use client';

import React, { useEffect, useState } from 'react';
import {
  getCardOfTheDay,
  getDailyAstroBackground,
  TarotCardItem,
} from '@/lib/tarot-and-daily';
import { MoodState, UserProfile } from '@/types/lunea';

interface TodayScreenProps {
  user: UserProfile;
  onGoToRelations: () => void;
}

const MOODS: Array<{ id: MoodState; label: string; emoji: string }> = [
  { id: 'calm', label: 'Спокойно', emoji: '🌿' },
  { id: 'anxious', label: 'Тревожно', emoji: '🌧️' },
  { id: 'inspired', label: 'Вдохновенно', emoji: '✨' },
  { id: 'tired', label: 'Устала', emoji: '🪫' },
  { id: 'uncertain', label: 'В раздумьях', emoji: '🌫️' },
];

export default function TodayScreen({
  user,
  onGoToRelations,
}: TodayScreenProps) {
  const [astro, setAstro] = useState(() => getDailyAstroBackground());
  const [card, setCard] = useState<TarotCardItem>(() => getCardOfTheDay());
  const [flipped, setFlipped] = useState(false);
  const [selectedMood, setSelectedMood] = useState<MoodState | null>(null);
  const [storiesOpen, setStoriesOpen] = useState(false);
  const [copiedStory, setCopiedStory] = useState(false);

  useEffect(() => {
    fetch('/api/daily')
      .then((r) => r.json())
      .then((data) => {
        if (data?.astro) setAstro(data.astro);
        if (data?.card) setCard(data.card);
      })
      .catch(() => {});
  }, []);

  const handleMoodSelect = async (mood: MoodState) => {
    setSelectedMood(mood);
    await fetch('/api/daily', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: user.id, mood }),
    }).catch(() => {});
  };

  const handleFlipCard = async () => {
    if (!flipped) {
      setFlipped(true);
      await fetch('/api/daily', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          mood: selectedMood,
          cardName: card.name,
          saveCard: true,
        }),
      }).catch(() => {});
    } else {
      setFlipped(false);
    }
  };

  const handleShareStory = async () => {
    const shareText = `LUNÉA AI · Карта дня: ${card.name} — «${card.dailyAdvice}» (${astro.sign})`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'LUNÉA AI — Карта дня',
          text: shareText,
        });
        return;
      }
      await navigator.clipboard?.writeText(shareText);
      setCopiedStory(true);
      setTimeout(() => setCopiedStory(false), 2500);
    } catch {
      setStoriesOpen(true);
    }
  };

  const name = user.display_name || user.first_name || 'подруга';

  return (
    <div className="space-y-4">
      {/* Приветствие и астро-фон дня */}
      <section className="lunea-card rounded-2xl p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-xl font-semibold text-[#F7F5F0]">
            Привет, {name} ✨
          </h1>
          <span className="text-[11px] px-2.5 py-1 rounded-full bg-[#E6C27A]/15 text-[#E6C27A] border border-[#E6C27A]/30 whitespace-nowrap">
            {astro.sign}
          </span>
        </div>
        <p className="text-xs text-[#D98A9C] font-medium">{astro.tone}</p>
        <p className="text-xs text-[#9DA3C2] leading-relaxed">{astro.note}</p>
      </section>

      {/* Виджет настроения (5 состояний) */}
      <section className="lunea-card rounded-2xl p-4">
        <p className="text-xs text-[#9DA3C2] mb-2.5">
          Как ты себя чувствуешь сейчас?
        </p>
        <div className="grid grid-cols-5 gap-1.5">
          {MOODS.map((m) => {
            const active = selectedMood === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => handleMoodSelect(m.id)}
                className={`flex flex-col items-center py-2 px-1 rounded-xl border text-center transition-all ${
                  active
                    ? 'bg-[#E6C27A]/20 border-[#E6C27A] text-[#F7F5F0]'
                    : 'bg-[#0B0D1E]/60 border-white/10 text-[#9DA3C2]'
                }`}
              >
                <span className="text-base mb-1">{m.emoji}</span>
                <span className="text-[10px] leading-tight">{m.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Интерактивная Карта дня */}
      <section className="lunea-card rounded-2xl p-5 text-center space-y-4">
        <div className="flex items-center justify-between text-xs text-[#9DA3C2]">
          <span>КАРТА ДНЯ</span>
          <span>{card.arcana}</span>
        </div>

        <div
          onClick={handleFlipCard}
          className="cursor-pointer rounded-2xl p-5 border border-[#E6C27A]/35 bg-gradient-to-b from-[#1A2049] to-[#0E122B] transition-all"
        >
          {!flipped ? (
            <div className="py-6 space-y-2">
              <div className="text-4xl">🌙</div>
              <p className="text-base font-semibold text-[#E6C27A]">
                Нажми, чтобы перевернуть карту
              </p>
              <p className="text-xs text-[#9DA3C2]">
                Твой символ и бережный ориентир на сегодня
              </p>
            </div>
          ) : (
            <div className="text-left space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-[#E6C27A]">
                  ✦ {card.name}
                </h2>
                <span className="text-[11px] text-[#9DA3C2]">Скрыть</span>
              </div>
              <p className="text-xs text-[#F7F5F0] leading-relaxed">
                {card.uprightMeaning}
              </p>
              <p className="text-xs text-[#D98A9C] leading-relaxed">
                <strong>В отношениях:</strong> {card.loveHint}
              </p>
              <div className="pt-2 border-t border-white/10 text-xs text-[#F5DFB0]">
                <strong>Совет дня:</strong> {card.dailyAdvice}
              </div>
            </div>
          )}
        </div>

        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={handleFlipCard}
            className="flex-1 py-3 rounded-xl lunea-gold-btn text-xs"
          >
            {flipped ? 'Перевернуть рубашкой' : 'Открыть карту дня'}
          </button>
          <button
            type="button"
            onClick={() => setStoriesOpen(true)}
            className="px-4 py-3 rounded-xl border border-[#E6C27A]/40 text-xs text-[#E6C27A] bg-[#E6C27A]/10"
          >
            В Stories ✨
          </button>
        </div>
      </section>

      {/* Быстрый переход в флагман «Отношения» */}
      <section className="lunea-card rounded-2xl p-4 flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-[#F7F5F0]">
            Застряла на переписке?
          </p>
          <p className="text-xs text-[#9DA3C2] mt-0.5">
            Разбор скриншота + 3 варианта ответа за 15 секунд
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToRelations}
          className="px-3.5 py-2.5 rounded-xl bg-[#E6C27A]/15 border border-[#E6C27A]/40 text-xs font-medium text-[#E6C27A] shrink-0"
        >
          Разобрать →
        </button>
      </section>

      {/* Модалка карточки для Stories */}
      {storiesOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-5">
          <div className="w-full max-w-xs rounded-3xl p-6 bg-gradient-to-b from-[#1B214C] via-[#10142E] to-[#0B0D1E] border border-[#E6C27A]/50 text-center space-y-4">
            <span className="text-[11px] tracking-[0.25em] uppercase text-[#E6C27A]">
              LUNÉA · КАРТА ДНЯ
            </span>
            <h3 className="text-2xl font-semibold text-[#F7F5F0]">
              {card.name}
            </h3>
            <p className="text-xs text-[#9DA3C2]">{astro.sign}</p>
            <p className="text-sm text-[#F5DFB0] leading-relaxed italic">
              «{card.dailyAdvice}»
            </p>
            <div className="pt-3 flex flex-col gap-2">
              <button
                type="button"
                onClick={handleShareStory}
                className="w-full py-2.5 rounded-xl lunea-gold-btn text-xs"
              >
                {copiedStory
                  ? 'Текст скопирован для Stories ✓'
                  : 'Поделиться / Скопировать'}
              </button>
              <button
                type="button"
                onClick={() => setStoriesOpen(false)}
                className="w-full py-2 text-xs text-[#9DA3C2]"
              >
                Закрыть карточку
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
