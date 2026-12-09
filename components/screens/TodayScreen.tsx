'use client';

import React, { useEffect, useState } from 'react';
import {
  getCardOfTheDay,
  getDailyAstroBackground,
  TAROT_DECK,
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

const THREE_CARDS_FAN = [
  { idx: 0, rotate: '-rotate-6 translate-y-1.5', label: 'I' },
  { idx: 1, rotate: 'rotate-0 -translate-y-1', label: 'II' },
  { idx: 2, rotate: 'rotate-6 translate-y-1.5', label: 'III' },
];

function getTodayKey() {
  return new Date().toISOString().slice(0, 10);
}

function pickDailyCardBySlot(slot: number, userId: string): TarotCardItem {
  const seedStr = `${getTodayKey()}:${userId}:${slot}`;
  const seed = seedStr.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return TAROT_DECK[seed % TAROT_DECK.length] || getCardOfTheDay();
}

export default function TodayScreen({
  user,
  onGoToRelations,
}: TodayScreenProps) {
  const [astro, setAstro] = useState(() => getDailyAstroBackground());
  const [card, setCard] = useState<TarotCardItem>(() => getCardOfTheDay());
  const [pickedSlot, setPickedSlot] = useState<number | null>(null);
  const [selectedMood, setSelectedMood] = useState<MoodState | null>(null);
  const [storiesOpen, setStoriesOpen] = useState(false);
  const [copiedStory, setCopiedStory] = useState(false);

  useEffect(() => {
    const storageKey = `lunea_daily_pick_${user.id}_${getTodayKey()}`;
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved !== null) {
        const slot = Number(saved);
        if (!Number.isNaN(slot)) {
          setPickedSlot(slot);
          setCard(pickDailyCardBySlot(slot, user.id));
        }
      }
    } catch {
      // Игнорируем, если localStorage недоступен
    }

    fetch('/api/daily')
      .then((r) => r.json())
      .then((data) => {
        if (data?.astro) setAstro(data.astro);
      })
      .catch(() => {});
  }, [user.id]);

  const handleMoodSelect = async (mood: MoodState) => {
    setSelectedMood(mood);
    await fetch('/api/daily', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: user.id, mood }),
    }).catch(() => {});
  };

  const handlePickCard = async (slot: number) => {
    const chosenCard = pickDailyCardBySlot(slot, user.id);
    setCard(chosenCard);
    setPickedSlot(slot);

    try {
      localStorage.setItem(
        `lunea_daily_pick_${user.id}_${getTodayKey()}`,
        String(slot)
      );
    } catch {
      // Игнорируем
    }

    await fetch('/api/daily', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: user.id,
        mood: selectedMood,
        cardName: chosenCard.name,
        saveCard: true,
      }),
    }).catch(() => {});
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
  const isRevealed = pickedSlot !== null;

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

      {/* Интерактивная Карта дня (выбор из 3 закрытых карт) */}
      <section className="lunea-card rounded-2xl p-5 text-center space-y-4">
        <div className="flex items-center justify-between text-xs text-[#9DA3C2]">
          <span>КАРТА ДНЯ</span>
          <span>{isRevealed ? card.arcana : 'Выбери 1 из 3'}</span>
        </div>

        {!isRevealed ? (
          <div className="space-y-4 py-2">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[#E6C27A]">
                Прислушайся к себе и выбери карту
              </p>
              <p className="text-xs text-[#9DA3C2]">
                Нажми на ту, к которой потянуло взгляд
              </p>
            </div>

            <div className="flex items-center justify-center gap-3 pt-2 pb-1">
              {THREE_CARDS_FAN.map((item) => (
                <button
                  key={item.idx}
                  type="button"
                  onClick={() => handlePickCard(item.idx)}
                  className={`group relative w-24 h-36 rounded-2xl border border-[#E6C27A]/45 bg-gradient-to-b from-[#1E2556] via-[#131738] to-[#0B0D1E] shadow-lg transition-all duration-300 hover:-translate-y-2 hover:border-[#E6C27A] hover:shadow-[#E6C27A]/20 flex flex-col items-center justify-between p-2.5 ${item.rotate}`}
                >
                  <div className="w-full h-full rounded-xl border border-[#E6C27A]/25 flex flex-col items-center justify-between py-2">
                    <span className="text-[10px] text-[#E6C27A]/70 tracking-widest">
                      ✦
                    </span>
                    <span className="text-2xl group-hover:scale-110 transition-transform">
                      🌙
                    </span>
                    <span className="text-[10px] text-[#E6C27A]/80 font-medium">
                      {item.label}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            <div className="rounded-2xl p-5 border border-[#E6C27A]/35 bg-gradient-to-b from-[#1A2049] to-[#0E122B] text-left space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-[#E6C27A]">
                  ✦ {card.name}
                </h2>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#E6C27A]/15 text-[#E6C27A]">
                  Карта выбрана
                </span>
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

            <button
              type="button"
              onClick={() => setStoriesOpen(true)}
              className="w-full py-3 rounded-xl lunea-gold-btn text-xs"
            >
              Поделиться картой в Stories ✨
            </button>
          </>
        )}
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