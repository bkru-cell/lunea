'use client';

import React, { useEffect, useState } from 'react';
import {
  getCardOfTheDay,
  TAROT_DECK,
  TarotCardItem,
} from '@/lib/tarot-and-daily';
import { UserProfile } from '@/types/lunea';
import TarotCardVisual from '@/components/TarotCardVisual';
import { NextCardTimer } from '@/components/NextCardTimer';

interface TodayScreenProps {
  user: UserProfile;
  onGoToRelations: () => void;
  onDiscussInChat?: (promptText: string) => void;
}

interface DailyAstroInfo {
  sign: string;
  tone: string;
  note: string;
}

const DEFAULT_DAILY_ASTRO: DailyAstroInfo = {
  sign: 'Астрофон дня',
  tone: 'Загружаю лунный ритм дня...',
  note: 'Сверяю положение Луны на сегодняшний день.',
};

const MOODS: Array<{ id: string; label: string; emoji: string }> = [
  { id: 'calm', label: 'Спокойно', emoji: '🌿' },
  { id: 'anxious', label: 'Тревожно', emoji: '🌧️' },
  { id: 'inspired', label: 'Вдохновенно', emoji: '✨' },
  { id: 'tired', label: 'Устала', emoji: '🪫' },
  { id: 'uncertain', label: 'В раздумьях', emoji: '🌫️' },
  { id: 'romantic', label: 'Влюблённо', emoji: '💗' },
  { id: 'uplifted', label: 'На подъёме', emoji: '☀️' },
  { id: 'irritated', label: 'Раздражение', emoji: '⚡' },
  { id: 'empty', label: 'Пустота', emoji: '🫧' },
  { id: 'changes', label: 'Жду перемен', emoji: '🦋' },
  { id: 'doubts', label: 'Сомнения', emoji: '🌀' },
  { id: 'silence', label: 'Хочется тишины', emoji: '🌙' },
];

const DEFAULT_VISIBLE_COUNT = 3;
const MAX_SELECTED_MOODS = 5;

const THREE_CARDS_FAN = [
  { idx: 0, label: 'I' },
  { idx: 1, label: 'II' },
  { idx: 2, label: 'III' },
];

function getTodayKey() {
  return new Date().toISOString().slice(0, 10);
}

function pickDailyCardBySlot(
  dayKey: string,
  slot: number,
  userId: string,
  shuffleSalt = 0
): TarotCardItem {
  const seedStr = `${dayKey}:${userId}:${slot}:${shuffleSalt}`;
  const seed = seedStr
    .split('')
    .reduce((acc, ch, i) => acc + ch.charCodeAt(0) * (i + 1), 0);
  return TAROT_DECK[seed % TAROT_DECK.length] || getCardOfTheDay(dayKey);
}

function getDailyShuffleStyle(idx: number, phase: number): React.CSSProperties {
  if (phase === 1) {
    if (idx === 0)
      return { transform: 'translate(92px, -16px) rotate(12deg)', zIndex: 30 };
    if (idx === 1)
      return { transform: 'translate(-22px, 12px) rotate(-10deg)', zIndex: 10 };
    return { transform: 'translate(-92px, -8px) rotate(-14deg)', zIndex: 20 };
  }
  if (phase === 2) {
    if (idx === 0)
      return { transform: 'translate(36px, 14px) rotate(-8deg)', zIndex: 10 };
    if (idx === 1)
      return { transform: 'translate(28px, -18px) rotate(9deg)', zIndex: 30 };
    return { transform: 'translate(-44px, 6px) rotate(10deg)', zIndex: 20 };
  }
  if (idx === 0) return { transform: 'rotate(-6deg) translateY(8px)', zIndex: 1 };
  if (idx === 1) return { transform: 'rotate(0deg) translateY(-6px)', zIndex: 2 };
  return { transform: 'rotate(6deg) translateY(8px)', zIndex: 1 };
}

function formatMoodLabels(ids: string[]): string {
  return ids
    .map((id) => MOODS.find((m) => m.id === id)?.label)
    .filter(Boolean)
    .join(', ');
}

export default function TodayScreen({
  user,
  onGoToRelations,
  onDiscussInChat,
}: TodayScreenProps) {
  const [dayKey, setDayKey] = useState<string>(() => getTodayKey());
  const [astro, setAstro] = useState<DailyAstroInfo>(DEFAULT_DAILY_ASTRO);
  const [card, setCard] = useState<TarotCardItem>(() => getCardOfTheDay(dayKey));
  const [pickedSlot, setPickedSlot] = useState<number | null>(null);
  const [pickingSlot, setPickingSlot] = useState<number | null>(null);
  const [shufflePhase, setShufflePhase] = useState<0 | 1 | 2>(0);
  const [shuffleSalt, setShuffleSalt] = useState(0);
  const [wasRestored, setWasRestored] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedMoods, setSelectedMoods] = useState<string[]>([]);
  const [moodsExpanded, setMoodsExpanded] = useState(false);
  const [storiesOpen, setStoriesOpen] = useState(false);
  const [copiedStory, setCopiedStory] = useState(false);

  const name = user.display_name || user.first_name || 'подруга';
  const shuffling = shufflePhase !== 0;

  // Следим за сменой календарных суток (раз в 30 сек), чтобы карта дня строго обновлялась раз в сутки
  useEffect(() => {
    const checkDayRollover = () => {
      const currentKey = getTodayKey();
      setDayKey((prev) => (prev === currentKey ? prev : currentKey));
    };
    const timer = setInterval(checkDayRollover, 30000);
    return () => clearInterval(timer);
  }, []);

  const fetchDeepCardDetail = async (
    currentDayKey: string,
    baseCard: TarotCardItem,
    slot: number,
    salt: number,
    moodText: string,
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
          mood: moodText,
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
        if (getTodayKey() !== currentDayKey) return;
        setCard(enrichedCard);
        try {
          localStorage.setItem(
            `lunea_daily_pick_${user.id}_${currentDayKey}`,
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
    const storageKey = `lunea_daily_pick_${user.id}_${dayKey}`;
    let restoredSlot: number | null = null;
    let restoredSalt = 0;
    let restoredBaseCard = getCardOfTheDay(dayKey);
    let hasSavedDeepCard = false;

    setPickedSlot(null);
    setPickingSlot(null);
    setShuffleSalt(0);
    setWasRestored(false);
    setCard(restoredBaseCard);

    try {
      const saved = localStorage.getItem(storageKey);
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (typeof parsed === 'number') {
          restoredSlot = parsed;
          restoredBaseCard = pickDailyCardBySlot(dayKey, parsed, user.id, 0);
          setPickedSlot(parsed);
          setWasRestored(true);
          setCard(restoredBaseCard);
        } else if (parsed && typeof parsed.slot === 'number') {
          restoredSlot = parsed.slot;
          restoredSalt = parsed.salt || 0;
          restoredBaseCard = pickDailyCardBySlot(
            dayKey,
            parsed.slot,
            user.id,
            restoredSalt
          );
          setPickedSlot(parsed.slot);
          setShuffleSalt(restoredSalt);
          setWasRestored(true);
          if (parsed.deepCard) {
            hasSavedDeepCard = true;
            setCard(parsed.deepCard);
          } else {
            setCard(restoredBaseCard);
          }
        }
      }
    } catch {
      // Игнорируем
    }

    fetch('/api/daily', { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        if (data?.astro) {
          setAstro(data.astro);
          if (restoredSlot !== null && !hasSavedDeepCard) {
            fetchDeepCardDetail(
              dayKey,
              restoredBaseCard,
              restoredSlot,
              restoredSalt,
              '',
              data.astro.sign
            );
          }
        } else if (restoredSlot !== null && !hasSavedDeepCard) {
          fetchDeepCardDetail(
            dayKey,
            restoredBaseCard,
            restoredSlot,
            restoredSalt,
            '',
            DEFAULT_DAILY_ASTRO.sign
          );
        }
      })
      .catch(() => {
        if (restoredSlot !== null && !hasSavedDeepCard) {
          fetchDeepCardDetail(
            dayKey,
            restoredBaseCard,
            restoredSlot,
            restoredSalt,
            '',
            DEFAULT_DAILY_ASTRO.sign
          );
        }
      });
  }, [user.id, dayKey]);

  const handleMoodToggle = async (moodId: string) => {
    const exists = selectedMoods.includes(moodId);
    let next: string[];
    if (exists) {
      next = selectedMoods.filter((id) => id !== moodId);
    } else {
      if (selectedMoods.length >= MAX_SELECTED_MOODS) return;
      next = [...selectedMoods, moodId];
    }
    setSelectedMoods(next);

    const moodText = formatMoodLabels(next);
    if (moodText) {
      await fetch('/api/daily', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id, mood: moodText }),
      }).catch(() => {});
    }
  };

  const handleShuffleDeck = () => {
    if (shuffling || pickingSlot !== null) return;
    setShuffleSalt((prev) => prev + Math.floor(Math.random() * 50) + 1);
    setShufflePhase(1);
    setTimeout(() => setShufflePhase(2), 260);
    setTimeout(() => setShufflePhase(0), 560);
  };

  const handlePickCard = (slot: number) => {
    if (pickingSlot !== null || shuffling) return;
    const currentDayKey = getTodayKey();
    if (currentDayKey !== dayKey) {
      setDayKey(currentDayKey);
    }

    const chosenCard = pickDailyCardBySlot(
      currentDayKey,
      slot,
      user.id,
      shuffleSalt
    );
    const moodText = formatMoodLabels(selectedMoods);
    setPickingSlot(slot);
    setWasRestored(false);

    setTimeout(() => {
      setCard(chosenCard);
      setPickedSlot(slot);
      setPickingSlot(null);

      try {
        localStorage.setItem(
          `lunea_daily_pick_${user.id}_${currentDayKey}`,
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
          mood: moodText || null,
          cardName: chosenCard.name,
          saveCard: true,
        }),
      }).catch(() => {});

      fetchDeepCardDetail(
        currentDayKey,
        chosenCard,
        slot,
        shuffleSalt,
        moodText,
        astro.sign
      );
    }, 300);
  };

  const handleDiscussDailyCard = () => {
    if (!onDiscussInChat) return;
    const moodText = formatMoodLabels(selectedMoods);
    const prompt = [
      `Давай обсудим мою карту дня (${dayKey}): «${card.name}» (${card.arcana}).`,
      astro.sign ? `Астрофон дня: ${astro.sign} (${astro.tone}).` : '',
      moodText ? `Моё состояние сегодня: ${moodText}.` : '',
      `Значение карты: ${card.uprightMeaning}`,
      `Совет дня: ${card.dailyAdvice}`,
      'Помоги прочувствовать, как этот знак и карта откликаются в моей жизни сегодня.',
    ]
      .filter(Boolean)
      .join('\n');
    onDiscussInChat(prompt);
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
  const visibleMoods = moodsExpanded
    ? MOODS
    : MOODS.filter(
        (m, idx) => idx < DEFAULT_VISIBLE_COUNT || selectedMoods.includes(m.id)
      );
  const hiddenCount = MOODS.length - visibleMoods.length;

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
        <p className="text-sm text-[#9DA3C2] leading-relaxed">{astro.note}</p>
      </section>

      <section className="lunea-card rounded-2xl p-4">
        <div className="flex items-center justify-between gap-2 mb-1">
          <p className="text-xs font-medium text-[#F7F5F0]">
            Как ты себя чувствуешь сейчас?
          </p>
          {selectedMoods.length > 0 && (
            <span className="text-[10px] text-[#E6C27A]">
              Выбрано: {selectedMoods.length}/{MAX_SELECTED_MOODS}
            </span>
          )}
        </div>
        <p className="text-[11px] text-[#9DA3C2] mb-3">
          Можно отметить несколько состояний — карта дня подстроится точнее
        </p>

        <div className="flex flex-wrap gap-2">
          {visibleMoods.map((m) => {
            const active = selectedMoods.includes(m.id);
            const reachedLimit =
              !active && selectedMoods.length >= MAX_SELECTED_MOODS;
            return (
              <button
                key={m.id}
                type="button"
                disabled={reachedLimit}
                onClick={() => handleMoodToggle(m.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-full border text-xs transition-all ${
                  active
                    ? 'bg-[#E6C27A]/20 border-[#E6C27A] text-[#F7F5F0]'
                    : 'bg-[#0B0D1E]/60 border-white/10 text-[#9DA3C2] hover:border-white/25'
                } ${reachedLimit ? 'opacity-40' : ''}`}
              >
                <span>{m.emoji}</span>
                <span>{m.label}</span>
              </button>
            );
          })}

          {!moodsExpanded && hiddenCount > 0 && (
            <button
              type="button"
              onClick={() => setMoodsExpanded(true)}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-full border border-[#E6C27A]/35 bg-[#E6C27A]/10 text-xs text-[#E6C27A] hover:border-[#E6C27A] transition-all"
            >
              + Ещё ({hiddenCount})
            </button>
          )}

          {moodsExpanded && (
            <button
              type="button"
              onClick={() => setMoodsExpanded(false)}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-full border border-white/15 bg-transparent text-xs text-[#9DA3C2] hover:text-[#F7F5F0] transition-all"
            >
              Свернуть
            </button>
          )}
        </div>
      </section>

      <section className="lunea-card rounded-3xl px-5 py-6 text-center space-y-5 overflow-hidden">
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

            <div className="flex items-center justify-center gap-3 pt-4 pb-4">
              {THREE_CARDS_FAN.map((item) => {
                const isPicking = pickingSlot === item.idx;
                const isOtherDimmed =
                  pickingSlot !== null && pickingSlot !== item.idx;
                const shuffleStyle = getDailyShuffleStyle(
                  item.idx,
                  shufflePhase
                );
                return (
                  <button
                    key={item.idx}
                    type="button"
                    disabled={shuffling}
                    onClick={() => handlePickCard(item.idx)}
                    style={
                      isPicking
                        ? { transform: 'translateY(-28px) scale(1.06)', zIndex: 40 }
                        : shuffleStyle
                    }
                    className={`group relative w-28 h-44 rounded-2xl border bg-gradient-to-b from-[#20275C] via-[#131738] to-[#0B0D1E] shadow-xl transition-all duration-300 ease-in-out flex flex-col items-center justify-between p-2.5 ${
                      isPicking
                        ? 'border-[#E6C27A] shadow-[#E6C27A]/35'
                        : isOtherDimmed
                          ? 'opacity-30 scale-95 border-[#E6C27A]/20'
                          : 'border-[#E6C27A]/45 hover:border-[#E6C27A] hover:shadow-[#E6C27A]/25'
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
              initiallyFlipped={wasRestored}
            />

            <NextCardTimer />

            {detailLoading && (
              <p className="text-[11px] text-[#E6C27A]/80 animate-pulse">
                ✨ Дополняю глубокий разбор карты дня...
              </p>
            )}

            <div className="flex flex-col gap-2">
              {onDiscussInChat && (
                <button
                  type="button"
                  onClick={handleDiscussDailyCard}
                  className="w-full py-3 rounded-xl bg-[#D98A9C]/20 border border-[#D98A9C]/40 text-xs font-medium text-[#F7F5F0]"
                >
                  💬 Обсудить карту дня в чате с подружкой
                </button>
              )}

              <button
                type="button"
                onClick={() => setStoriesOpen(true)}
                className="w-full py-3 rounded-xl lunea-gold-btn text-xs"
              >
                Поделиться картой в Stories ✨
              </button>
            </div>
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