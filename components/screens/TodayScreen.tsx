'use client';

import React, { useEffect, useState } from 'react';
import {
  getCardOfTheDay,
  getDailyAstroBackground,
  TAROT_DECK,
  TarotCardItem,
} from '@/lib/tarot-and-daily';
import { MoodState, UserProfile } from '@/types/lunea';
import TarotCardVisual from '@/components/TarotCardVisual';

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
  {
    idx: 0,
    rotate: '-rotate-6 translate-y-2',
    shuffleShift: 'translate-x-28 -rotate-3 scale-95',
    label: 'I',
  },
  {
    idx: 1,
    rotate: 'rotate-0 -translate-y-1.5',
    shuffleShift: 'translate-x-0 rotate-3 scale-105',
    label: 'II',
  },
  {
    idx: 2,
    rotate: 'rotate-6 translate-y-2',
    shuffleShift: '-translate-x-28 -rotate-3 scale-95',
    label: 'III',
  },
];

function getTodayKey() {
  return new Date().toISOString().slice(0, 10);
}

function pickDailyCardBySlot(
  slot: number,
  userId: string,
  shuffleSalt = 0
): TarotCardItem {
  const seedStr = `${getTodayKey()}:${userId}:${slot}:${shuffleSalt}`;
  const seed = seedStr
    .split('')
    .reduce((acc, ch, i) => acc + ch.charCodeAt(0) * (i + 1), 0);
  return TAROT_DECK[seed % TAROT_DECK.length] || getCardOfTheDay();
}

export default function TodayScreen({
  user,
  onGoToRelations,
}: TodayScreenProps) {
  const [astro, setAstro] = useState(() => getDailyAstroBackground());
  const [card, setCard] = useState<TarotCardItem>(() => getCardOfTheDay());
  const [pickedSlot, setPickedSlot] = useState<number | null>(null);
  const [pickingSlot, setPickingSlot] = useState<number | null>(null);
  const [shuffling, setShuffling] = useState(false);
  const [shuffleSalt, setShuffleSalt] = useState(0);
  const [wasRestored, setWasRestored] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedMood, setSelectedMood] = useState<MoodState | null>(null);
  const [storiesOpen, setStoriesOpen] = useState(false);
  const [copiedStory, setCopiedStory] = useState(false);

  const name = user.display_name || user.first_name || 'подруга';

  const fetchDeepCardDetail = async (
    baseCard: TarotCardItem,
    slot: number,
    salt: number,
    moodValue: MoodState | null,
    astroSignValue: string
  ) => {
    setDetailLoading(true);
    try {
      const res = await fetch('/api/daily/card-detail', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cardName: baseCard.name,
          arcana: baseCard.arcana,
          baseMeaning: baseCard.uprightMeaning,
          baseLoveHint: baseCard.loveHint,
          baseAdvice: baseCard.dailyAdvice,
          mood: moodValue || '',
          astroSign: astroSignValue,
          userName: name,
        }),
      });
      if (res.ok) {
        const detail = await res.json();
        const enrichedCard: TarotCardItem = {
          ...baseCard,
          uprightMeaning: detail.deep_meaning || baseCard.uprightMeaning,
          loveHint: detail.love_hint || baseCard.loveHint,
          dailyAdvice: detail.daily_advice || baseCard.dailyAdvice,
        };
        setCard(enrichedCard);
        try {
          localStorage.setItem(
            `lunea_daily_pick_${user.id}_${getTodayKey()}`,
            JSON.stringify({ slot, salt, deepCard: enrichedCard })
          );
        } catch {
          // Игнорируем
        }
      }
    } catch {
      // Оставляем базовое описание
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => {
    const storageKey = `lunea_daily_pick_${user.id}_${getTodayKey()}`;
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (typeof parsed === 'number') {
          const base = pickDailyCardBySlot(parsed, user.id, 0);
          setPickedSlot(parsed);
          setWasRestored(true);
          setCard(base);
          fetchDeepCardDetail(base, parsed, 0, null, astro.sign);
        } else if (parsed && typeof parsed.slot === 'number') {
          const base = pickDailyCardBySlot(
            parsed.slot,
            user.id,
            parsed.salt || 0
          );
          setPickedSlot(parsed.slot);
          setShuffleSalt(parsed.salt || 0);
          setWasRestored(true);
          if (parsed.deepCard) {
            setCard(parsed.deepCard);
          } else {
            setCard(base);
            fetchDeepCardDetail(
              base,
              parsed.slot,
              parsed.salt || 0,
              null,
              astro.sign
            );
          }
        }
      }
    } catch {
      // Игнорируем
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

  const handleShuffleDeck = () => {
    if (shuffling || pickingSlot !== null) return;
    setShuffling(true);
    setShuffleSalt((prev) => prev + Math.floor(Math.random() * 50) + 1);
    setTimeout(() => {
      setShuffling(false);
    }, 650);
  };

  const handlePickCard = (slot: number) => {
    if (pickingSlot !== null || shuffling) return;
    const chosenCard = pickDailyCardBySlot(slot, user.id, shuffleSalt);
    setPickingSlot(slot);
    setWasRestored(false);

    setTimeout(() => {
      setCard(chosenCard);
      setPickedSlot(slot);
      setPickingSlot(null);

      try {
        localStorage.setItem(
          `lunea_daily_pick_${user.id}_${getTodayKey()}`,
          JSON.stringify({ slot, salt: shuffleSalt })
        );
      } catch {
        // Игнорируем
      }

      fetch('/api/daily', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          mood: selectedMood,
          cardName: chosenCard.name,
          saveCard: true,
        }),
      }).catch(() => {});

      fetchDeepCardDetail(
        chosenCard,
        slot,
        shuffleSalt,
        selectedMood,
        astro.sign
      );
    }, 320);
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

  const isRevealed = pickedSlot !== null;

  return (
    <div className="space-y-4">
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

      <section className="lunea-card rounded-3xl px-5 py-6 text-center space-y-5">
        <div className="flex items-center justify-between text-xs text-[#9DA3C2]">
          <span className="tracking-[0.2em] uppercase text-[#E6C27A] font-medium">
            Карта дня
          </span>
          <span>{isRevealed ? card.arcana : 'Выбери 1 из 3'}</span>
        </div>

        {!isRevealed ? (
          <div className="space-y-5 py-2">
            <div className="space-y-1.5">
              <p className="text-base font-semibold text-[#F7F5F0]">
                {shuffling
                  ? 'Перемешиваю колоду...'
                  : 'Прислушайся к себе и выбери карту'}
              </p>
              <p className="text-xs text-[#9DA3C2]">
                Нажми на ту, к которой потянуло взгляд
              </p>
            </div>

            <div className="flex items-center justify-center gap-3 pt-3 pb-3">
              {THREE_CARDS_FAN.map((item) => {
                const isPicking = pickingSlot === item.idx;
                const isOtherDimmed =
                  pickingSlot !== null && pickingSlot !== item.idx;
                return (
                  <button
                    key={item.idx}
                    type="button"
                    disabled={shuffling}
                    onClick={() => handlePickCard(item.idx)}
                    className={`group relative w-28 h-44 rounded-2xl border bg-gradient-to-b from-[#20275C] via-[#131738] to-[#0B0D1E] shadow-xl transition-all duration-300 flex flex-col items-center justify-between p-2.5 ${
                      shuffling
                        ? `${item.shuffleShift} border-[#E6C27A]/70`
                        : item.rotate
                    } ${
                      isPicking
                        ? '-translate-y-8 scale-105 border-[#E6C27A] shadow-[#E6C27A]/35 z-20'
                        : isOtherDimmed
                          ? 'opacity-30 scale-95 border-[#E6C27A]/20'
                          : 'border-[#E6C27A]/45 hover:-translate-y-3 hover:border-[#E6C27A] hover:shadow-[#E6C27A]/25'
                    }`}
                  >
                    <div className="w-full h-full rounded-xl border border-[#E6C27A]/25 flex flex-col items-center justify-between py-3">
                      <span className="text-[11px] text-[#E6C27A]/70 tracking-widest">
                        ✦
                      </span>
                      <div className="w-12 h-12 rounded-full border border-[#E6C27A]/25 bg-[#E6C27A]/5 flex items-center justify-center">
                        <span className="text-3xl group-hover:scale-110 transition-transform">
                          🌙
                        </span>
                      </div>
                      <span className="text-[11px] text-[#E6C27A]/85 font-medium tracking-widest">
                        {item.label}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              disabled={shuffling || pickingSlot !== null}
              onClick={handleShuffleDeck}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B0D1E]/85 border border-[#E6C27A]/30 text-xs text-[#E6C27A] hover:border-[#E6C27A] disabled:opacity-50 transition-all"
            >
              <span className={shuffling ? 'animate-spin' : ''}>🔀</span>
              <span>{shuffling ? 'Тасую...' : 'Перемешать колоду'}</span>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <TarotCardVisual
              name={card.name}
              arcana={card.arcana}
              meaning={card.uprightMeaning}
              loveHint={card.loveHint}
              advice={card.dailyAdvice}
              size="lg"
              autoFlipDelay={260}
              initiallyFlipped={wasRestored}
            />

            {detailLoading && (
              <p className="text-[11px] text-[#E6C27A]/80 animate-pulse">
                ✨ Дополняю глубокий разбор карты дня...
              </p>
            )}

            <button
              type="button"
              onClick={() => setStoriesOpen(true)}
              className="w-full py-3 rounded-xl lunea-gold-btn text-xs"
            >
              Поделиться картой в Stories ✨
            </button>
          </div>
        )}
      </section>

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