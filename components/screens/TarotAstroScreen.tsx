'use client';

import React, { useEffect, useRef, useState } from 'react';
import { SpreadKey } from '@/app/api/tarot/route';
import { NatalChartResult } from '@/app/api/astro/natal/route';
import { UserMemory, UserProfile } from '@/types/lunea';
import TarotCardVisual from '@/components/TarotCardVisual';
import PersonDataFields from '@/components/PersonDataFields';
import NatalChartWheel from '@/components/NatalChartWheel';
import NatalChartChapters from '@/components/NatalChartChapters';
import DestinyMatrixSection from '@/components/DestinyMatrixSection';

interface TarotAstroScreenProps {
  user: UserProfile;
  memory: UserMemory | null;
  onMemoryUpdate: (m: UserMemory) => void;
  onUserUpdate?: (u: UserProfile) => void;
  onOpenPaywall?: () => void;
  onDiscussInChat: (promptText: string) => void;
}

interface DrawnCardItem {
  position: string;
  name: string;
  arcana: string;
  meaning: string;
  loveHint: string;
  advice: string;
}

const SPREADS: Array<{
  key: SpreadKey;
  title: string;
  subtitle: string;
  countLabel: string;
  fullWidth?: boolean;
}> = [
  {
    key: 'between_us',
    title: 'Что между нами',
    subtitle: 'Энергии, связь и точка роста',
    countLabel: '3 карты',
  },
  {
    key: 'his_motives',
    title: 'Его истинные мотивы',
    subtitle: 'Что за словами и паузами',
    countLabel: '3 карты',
  },
  {
    key: 'choice_ahead',
    title: 'Выбор / что дальше',
    subtitle: 'Сравнение направлений шага',
    countLabel: '3 карты',
  },
  {
    key: 'daily_advice',
    title: 'Совет дня',
    subtitle: 'Короткий фокус на сейчас',
    countLabel: '1 карта',
  },
  {
    key: 'custom_question',
    title: '✨ Свой вопрос',
    subtitle: 'Любая тема: отношения, работа, выбор, внутреннее состояние',
    countLabel: '3 карты',
    fullWidth: true,
  },
];

// 11 карт в веере для ощущения полноценной колоды
const FAN_CARDS = [
  { id: 0, rotate: -20, offsetY: 16 },
  { id: 1, rotate: -16, offsetY: 11 },
  { id: 2, rotate: -12, offsetY: 7 },
  { id: 3, rotate: -8, offsetY: 4 },
  { id: 4, rotate: -4, offsetY: 1 },
  { id: 5, rotate: 0, offsetY: 0 },
  { id: 6, rotate: 4, offsetY: 1 },
  { id: 7, rotate: 8, offsetY: 4 },
  { id: 8, rotate: 12, offsetY: 7 },
  { id: 9, rotate: 16, offsetY: 11 },
  { id: 10, rotate: 20, offsetY: 16 },
];

const CUSTOM_QUESTION_EXAMPLES = [
  'Что сейчас тормозит мой рост в работе и на что опереться?',
  'Как мне лучше поступить в этой ситуации, чтобы не жалеть?',
  'На что важно обратить внимание в ближайшие 2 недели?',
];

const TAROT_LOADING_STEPS = [
  'Тасую колоду и настраиваюсь на твой запрос...',
  'Раскрываю выбранные тобой карты...',
  'Связываю символы карт с твоим контекстом...',
  'Собираю цельный ответ и практический ориентир...',
];

const NATAL_LOADING_STEPS = [
  'Строю положение Солнца, Луны и Асцендента...',
  'Анализирую Венеру, Марс и Меркурий...',
  'Расшифровываю кармический хвост и узлы...',
  'Собираю подробный разбор по всем 7 сферам...',
];

function smoothScrollToElement(el: HTMLElement, duration = 1200) {
  const startY = window.scrollY;
  const targetY = el.getBoundingClientRect().top + window.scrollY - 76;
  const distance = targetY - startY;
  const startTime = performance.now();

  const easeInOutCubic = (t: number) =>
    t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

  const step = (now: number) => {
    const elapsed = now - startTime;
    const progress = Math.min(elapsed / duration, 1);
    window.scrollTo(0, startY + distance * easeInOutCubic(progress));
    if (progress < 1) {
      requestAnimationFrame(step);
    }
  };

  requestAnimationFrame(step);
}

function getFanCardTransform(
  index: number,
  rotate: number,
  offsetY: number,
  isSelected: boolean,
  shufflePhase: 0 | 1 | 2 | 3
): React.CSSProperties {
  const center = 5;
  const distFromCenter = index - center;

  if (shufflePhase === 1) {
    // Фаза 1: колода делится на 2 половины и расходится в стороны
    const isLeftHalf = index < center;
    const xShift = isLeftHalf ? -48 - distFromCenter * 5 : 48 - distFromCenter * 5;
    const yShift = isLeftHalf ? -10 : 8;
    const rot = isLeftHalf ? -12 : 12;
    return {
      transform: `translate(${xShift}px, ${yShift}px) rotate(${rot}deg)`,
      zIndex: isLeftHalf ? 20 + index : 10 + index,
    };
  }
  if (shufflePhase === 2) {
    // Фаза 2: обе половины «врезаются» друг в друга (перехлёст)
    const isEven = index % 2 === 0;
    const xShift = -distFromCenter * 10 + (isEven ? 14 : -14);
    const yShift = isEven ? -14 : 10;
    const rot = isEven ? 7 : -7;
    return {
      transform: `translate(${xShift}px, ${yShift}px) rotate(${rot}deg)`,
      zIndex: isEven ? 35 + index : 15 + index,
    };
  }
  if (shufflePhase === 3) {
    // Фаза 3: обратное перекрещивание перед раскладкой в веер
    const isEven = index % 2 === 0;
    const xShift = -distFromCenter * 8 + (isEven ? -16 : 16);
    const yShift = isEven ? 10 : -12;
    const rot = isEven ? -6 : 6;
    return {
      transform: `translate(${xShift}px, ${yShift}px) rotate(${rot}deg)`,
      zIndex: isEven ? 15 + index : 35 + index,
    };
  }
  return {
    transform: `rotate(${rotate}deg) translateY(${isSelected ? -16 : offsetY}px)`,
    zIndex: isSelected ? 30 + index : index + 1,
  };
}

export default function TarotAstroScreen({
  user,
  memory,
  onMemoryUpdate,
  onUserUpdate,
  onOpenPaywall,
  onDiscussInChat,
}: TarotAstroScreenProps) {
  const [section, setSection] = useState<'tarot' | 'astro' | 'matrix'>('tarot');

  const decrementLocalCredit = () => {
    if (!onUserUpdate || user.is_admin) return;
    const hasActiveSub =
      ['week', 'month', 'year'].includes(String(user.plan_code || '')) &&
      Boolean(user.subscription_expires_at) &&
      new Date(user.subscription_expires_at!).getTime() > Date.now();
    if (hasActiveSub) return;
    const freeLeft = Number(user.free_deep_readings_left || 0);
    const paidLeft = Number(user.paid_deep_readings_left || 0);
    onUserUpdate({
      ...user,
      free_deep_readings_left: freeLeft > 0 ? freeLeft - 1 : freeLeft,
      paid_deep_readings_left: freeLeft > 0 ? paidLeft : Math.max(0, paidLeft - 1),
    });
  };

  // Состояние Таро
  const [selectedSpread, setSelectedSpread] = useState<SpreadKey>('between_us');
  const [selectedFanCards, setSelectedFanCards] = useState<number[]>([]);
  const [shufflePhase, setShufflePhase] = useState<0 | 1 | 2 | 3>(0);
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0);
  const [spreadTitle, setSpreadTitle] = useState('');
  const [cards, setCards] = useState<DrawnCardItem[]>([]);
  const [synthesis, setSynthesis] = useState('');
  const resultsRef = useRef<HTMLDivElement | null>(null);

  // Состояние Натальной карты
  const [astroMode, setAstroMode] = useState<'self' | 'other'>('self');
  const [selfName, setSelfName] = useState(
    user.display_name || user.first_name || ''
  );
  const [selfBirthDate, setSelfBirthDate] = useState(user.birth_date || '');
  const [selfBirthTime, setSelfBirthTime] = useState(user.birth_time || '');
  const [selfBirthCity, setSelfBirthCity] = useState(user.birth_city || '');

  const [otherName, setOtherName] = useState('');
  const [otherBirthDate, setOtherBirthDate] = useState('1998-06-15');
  const [otherBirthTime, setOtherBirthTime] = useState('');
  const [otherBirthCity, setOtherBirthCity] = useState('');

  const [natalLoading, setNatalLoading] = useState(false);
  const [natalLoadingStep, setNatalLoadingStep] = useState(0);
  const [natalError, setNatalError] = useState('');
  const [selfChart, setSelfChart] = useState<NatalChartResult | null>(null);
  const [otherChart, setOtherChart] = useState<NatalChartResult | null>(null);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const shufflingFan = shufflePhase !== 0;

  useEffect(() => {
    if (!loading) {
      setLoadingStep(0);
      return;
    }
    const timer = setInterval(() => {
      setLoadingStep((prev) => (prev + 1) % TAROT_LOADING_STEPS.length);
    }, 3000);
    return () => clearInterval(timer);
  }, [loading]);

  useEffect(() => {
    if (!natalLoading) {
      setNatalLoadingStep(0);
      return;
    }
    const timer = setInterval(() => {
      setNatalLoadingStep((prev) => (prev + 1) % NATAL_LOADING_STEPS.length);
    }, 3200);
    return () => clearInterval(timer);
  }, [natalLoading]);

  // Медленная плавная автопрокрутка вниз, когда карты расклада загрузились
  useEffect(() => {
    if (!loading && cards.length > 0 && resultsRef.current) {
      const targetEl = resultsRef.current;
      const timer = setTimeout(() => {
        smoothScrollToElement(targetEl, 1200);
      }, 200);
      return () => clearTimeout(timer);
    }
  }, [loading, cards.length]);

  useEffect(() => {
    fetch(`/api/astro/natal?userId=${encodeURIComponent(user.id)}`, {
      cache: 'no-store',
    })
      .then((r) => r.json())
      .then((d) => {
        if (d?.chart) setSelfChart(d.chart);
      })
      .catch(() => {});
  }, [user.id]);

  const isCustomSpread = selectedSpread === 'custom_question';
  const requiredCardCount = selectedSpread === 'daily_advice' ? 1 : 3;
  const fanReady = selectedFanCards.length === requiredCardCount;
  const hasActiveSubForTarot =
    Boolean(user.is_admin) ||
    (['week', 'month', 'year'].includes(String(user.plan_code || '')) &&
      Boolean(user.subscription_expires_at) &&
      new Date(user.subscription_expires_at!).getTime() > Date.now());
  const isOutOfReadings =
    !hasActiveSubForTarot &&
    Number(user.free_deep_readings_left || 0) + Number(user.paid_deep_readings_left || 0) <= 0;
  const canSubmitTarot =
    !loading && fanReady && (!isCustomSpread || question.trim().length > 0);

  const handleSelectSpread = (key: SpreadKey) => {
    setSelectedSpread(key);
    setSelectedFanCards([]);
  };

  const handleShuffleFan = () => {
    if (loading || shufflingFan) return;
    setSelectedFanCards([]);
    setShufflePhase(1);
    setTimeout(() => setShufflePhase(2), 250);
    setTimeout(() => setShufflePhase(3), 500);
    setTimeout(() => setShufflePhase(0), 780);
  };

  const handleToggleFanCard = (cardId: number) => {
    if (loading || shufflingFan) return;
    setSelectedFanCards((prev) => {
      if (prev.includes(cardId)) {
        return prev.filter((id) => id !== cardId);
      }
      if (prev.length >= requiredCardCount) {
        if (requiredCardCount === 1) return [cardId];
        return prev;
      }
      return [...prev, cardId];
    });
  };

  const handleDrawSpread = async () => {
    if (isOutOfReadings) {
      onOpenPaywall?.();
      return;
    }
    if (!canSubmitTarot) return;
    setLoading(true);
    setCards([]);
    setSynthesis('');
    try {
      const res = await fetch('/api/tarot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          spreadKey: selectedSpread,
          question,
          selectedIndices: selectedFanCards,
          userName: user.display_name || user.first_name || 'подруга',
        }),
      });
      const data = await res.json();
      if (res.status === 402 || data?.limitReached) {
        onUserUpdate?.({ ...user, free_deep_readings_left: 0, paid_deep_readings_left: 0 });
        onOpenPaywall?.();
        return;
      }
      if (res.ok) {
        decrementLocalCredit();
        setSpreadTitle(data.spreadTitle);
        setCards(data.cards || []);
        setSynthesis(data.synthesis || '');
        setSelectedFanCards([]);

        const newEntries = (data.cards || []).map((c: DrawnCardItem) => ({
          card_name: c.name,
          spread: selectedSpread,
          date: new Date().toISOString().slice(0, 10),
        }));
        const prevTarot = Array.isArray(memory?.recent_tarot)
          ? memory?.recent_tarot
          : [];
        onMemoryUpdate({
          user_id: user.id,
          astro_summary: memory?.astro_summary || {},
          relationships_context: memory?.relationships_context || [],
          facts: memory?.facts || [],
          recent_tarot: [...newEntries, ...prevTarot].slice(0, 15),
          mood_history: memory?.mood_history || [],
        });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCalculateNatal = async (e: React.FormEvent) => {
    e.preventDefault();
    setNatalError('');

    const isSelf = astroMode === 'self';
    const targetName = isSelf
      ? selfName.trim() || user.display_name || user.first_name || 'Ты'
      : otherName.trim();
    const targetDate = isSelf ? selfBirthDate : otherBirthDate;
    const targetTime = isSelf ? selfBirthTime : otherBirthTime;
    const targetCity = isSelf ? selfBirthCity : otherBirthCity;

    if (!isSelf && !targetName) {
      setNatalError('Укажи имя человека');
      return;
    }
    if (!targetDate) {
      setNatalError('Укажи дату рождения');
      return;
    }

    setNatalLoading(true);
    setExpandedIds({});
    try {
      const res = await fetch('/api/astro/natal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          isSelf,
          name: targetName,
          birthDate: targetDate,
          birthTime: targetTime,
          birthCity: targetCity,
        }),
      });
      const data = await res.json();
      if (res.status === 402 || data?.limitReached) {
        onUserUpdate?.({ ...user, free_deep_readings_left: 0, paid_deep_readings_left: 0 });
        onOpenPaywall?.();
        throw new Error(data?.error || 'Бесплатные разборы закончились');
      }
      if (!res.ok) {
        throw new Error(data?.error || 'Не удалось построить карту');
      }
      if (!data?.cached) {
        decrementLocalCredit();
      }
      if (isSelf) {
        setSelfChart(data.chart);
      } else {
        setOtherChart(data.chart);
      }
    } catch (err: unknown) {
      setNatalError(
        err instanceof Error ? err.message : 'Ошибка расчёта натальной карты'
      );
    } finally {
      setNatalLoading(false);
    }
  };

  const toggleSection = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const activeChart = astroMode === 'self' ? selfChart : otherChart;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[#141833] border border-[#E6C27A]/15">
        <button
          type="button"
          onClick={() => setSection('tarot')}
          className={`py-2.5 rounded-xl text-xs font-medium ${
            section === 'tarot' ? 'lunea-gold-btn' : 'text-[#9DA3C2]'
          }`}
        >
          🔮 Таро
        </button>
        <button
          type="button"
          onClick={() => setSection('astro')}
          className={`py-2.5 rounded-xl text-xs font-medium ${
            section === 'astro' ? 'lunea-gold-btn' : 'text-[#9DA3C2]'
          }`}
        >
          ✨ Наталка
        </button>
        <button
          type="button"
          onClick={() => setSection('matrix')}
          className={`py-2.5 rounded-xl text-xs font-medium transition-all ${section === 'matrix' ? 'lunea-gold-btn' : 'text-[#9DA3C2]'}`}
        >
          💎 Матрица
        </button>
      </div>

      {section === 'tarot' && (
        <div className="space-y-4">
          <section className="lunea-card rounded-2xl p-4 space-y-3.5">
            <h2 className="text-base font-semibold text-[#F7F5F0]">
              Выбери расклад
            </h2>
            <div className="grid grid-cols-2 gap-2">
              {SPREADS.map((sp) => {
                const active = selectedSpread === sp.key;
                return (
                  <button
                    key={sp.key}
                    type="button"
                    disabled={loading}
                    onClick={() => handleSelectSpread(sp.key)}
                    className={`p-3 rounded-xl border text-left transition-all disabled:opacity-60 ${
                      sp.fullWidth ? 'col-span-2' : ''
                    } ${
                      active
                        ? 'bg-[#E6C27A]/15 border-[#E6C27A]'
                        : 'bg-[#0B0D1E]/70 border-white/10'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold text-[#F7F5F0]">
                        {sp.title}
                      </span>
                      <span className="text-[10px] text-[#E6C27A] shrink-0">
                        {sp.countLabel}
                      </span>
                    </div>
                    <p className="text-[10px] text-[#9DA3C2] mt-1">
                      {sp.subtitle}
                    </p>
                  </button>
                );
              })}
            </div>

            {isCustomSpread && (
              <div className="rounded-xl bg-[#0B0D1E]/85 border border-[#E6C27A]/25 p-3 space-y-2">
                <p className="text-[11px] font-medium text-[#E6C27A]">
                  💡 Как лучше задать вопрос картам
                </p>
                <p className="text-xs text-[#9DA3C2] leading-relaxed">
                  Лучше спрашивать открыто — вместо «да/нет» используй{' '}
                  <span className="text-[#F7F5F0]">
                    «что происходит…», «что скрыто…», «как мне лучше поступить…»
                  </span>
                  .
                </p>
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {CUSTOM_QUESTION_EXAMPLES.map((ex) => (
                    <button
                      key={ex}
                      type="button"
                      disabled={loading}
                      onClick={() => setQuestion(ex)}
                      className="text-left text-[11px] px-2.5 py-1 rounded-lg bg-[#141833] border border-white/10 text-[#F5DFB0] hover:border-[#E6C27A]/50"
                    >
                      {ex}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs text-[#9DA3C2] mb-1">
                {isCustomSpread
                  ? 'Твой вопрос картам (обязательно)'
                  : 'Твой вопрос картам (необязательно)'}
              </label>
              <input
                type="text"
                disabled={loading}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder={
                  isCustomSpread
                    ? 'Например: что поможет мне принять верное решение по новой работе?'
                    : 'Например: стоит ли первой писать после паузы?'
                }
                className="w-full rounded-xl bg-[#0B0D1E] border border-[#E6C27A]/20 px-3 h-[42px] text-xs text-[#F7F5F0] focus:outline-none focus:border-[#E6C27A] disabled:opacity-60"
              />
            </div>

            {/* Веер из 11 закрытых карт */}
            <div className="rounded-2xl bg-[#0B0D1E]/80 border border-[#E6C27A]/20 px-2 py-3.5 space-y-3 overflow-hidden">
              <div className="flex items-center justify-between px-1.5">
                <p className="text-xs font-medium text-[#F7F5F0]">
                  Выбери{' '}
                  {requiredCardCount === 1 ? '1 карту' : '3 карты'} из колоды
                </p>
                <span className="text-[11px] font-semibold text-[#E6C27A]">
                  {selectedFanCards.length} / {requiredCardCount}
                </span>
              </div>

              <div className="flex items-end justify-center pt-6 pb-5 px-1">
                {FAN_CARDS.map((fc, index) => {
                  const pickOrder = selectedFanCards.indexOf(fc.id);
                  const isSelected = pickOrder !== -1;
                  const cardStyle = getFanCardTransform(
                    index,
                    fc.rotate,
                    fc.offsetY,
                    isSelected,
                    shufflePhase
                  );
                  return (
                    <button
                      key={fc.id}
                      type="button"
                      disabled={loading || shufflingFan}
                      onClick={() => handleToggleFanCard(fc.id)}
                      style={cardStyle}
                      className={`relative -mx-3 w-[48px] h-[80px] rounded-xl border transition-all duration-300 ease-in-out flex flex-col items-center justify-center shrink-0 ${
                        isSelected
                          ? 'bg-gradient-to-b from-[#2A3370] to-[#121636] border-[#E6C27A] shadow-lg shadow-[#E6C27A]/35'
                          : 'bg-gradient-to-b from-[#1A2049] to-[#0B0D1E] border-[#E6C27A]/35 hover:border-[#E6C27A]/70'
                      }`}
                    >
                      <div className="w-[38px] h-[68px] rounded-lg border border-[#E6C27A]/25 flex flex-col items-center justify-center">
                        {isSelected ? (
                          <span className="w-5 h-5 rounded-full bg-[#E6C27A] text-[#0B0D1E] text-[11px] font-bold flex items-center justify-center">
                            {pickOrder + 1}
                          </span>
                        ) : (
                          <span className="text-sm text-[#E6C27A]/80">🌙</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="text-center pt-0.5">
                <button
                  type="button"
                  disabled={loading || shufflingFan}
                  onClick={handleShuffleFan}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#141833] border border-[#E6C27A]/30 text-[11px] text-[#E6C27A] hover:border-[#E6C27A] disabled:opacity-50"
                >
                  <span className={shufflingFan ? 'animate-spin' : ''}>🔀</span>
                  <span>
                    {shufflingFan ? 'Тасую колоду...' : 'Перемешать колоду'}
                  </span>
                </button>
              </div>
            </div>

            <button
              type="button"
              disabled={loading || (!isOutOfReadings && !canSubmitTarot)}
              onClick={handleDrawSpread}
              className="w-full py-3.5 rounded-2xl lunea-gold-btn text-xs disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <span className="w-4 h-4 rounded-full border-2 border-[#0B0D1E]/30 border-t-[#0B0D1E] animate-spin" />
                  <span>Раскрываю карты...</span>
                </>
              ) : !fanReady ? (
                `Выбери ещё ${requiredCardCount - selectedFanCards.length} ${
                  requiredCardCount - selectedFanCards.length === 1
                    ? 'карту'
                    : 'карты'
                } в колоде`
              ) : (
                'Раскрыть выбранные карты ✨'
              )}
            </button>
          </section>

          {loading && (
            <section className="lunea-card rounded-2xl p-5 text-center space-y-3 border border-[#E6C27A]/30">
              <div className="relative w-12 h-12 mx-auto flex items-center justify-center">
                <div className="absolute inset-0 rounded-full border-2 border-[#E6C27A]/20 border-t-[#E6C27A] animate-spin" />
                <span className="text-lg">🔮</span>
              </div>

              <div className="space-y-1">
                <p className="text-sm font-medium text-[#F7F5F0] animate-pulse">
                  {TAROT_LOADING_STEPS[loadingStep]}
                </p>
                <p className="text-xs text-[#9DA3C2]">
                  Обычно занимает 8–15 секунд · не закрывай экран
                </p>
              </div>

              <div className="w-full h-1.5 rounded-full bg-[#0B0D1E] overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#E6C27A] to-[#D98A9C] transition-all duration-700"
                  style={{
                    width: `${
                      ((loadingStep + 1) / TAROT_LOADING_STEPS.length) * 90
                    }%`,
                  }}
                />
              </div>
            </section>
          )}

          {cards.length > 0 && !loading && (
            <section ref={resultsRef} className="space-y-4 scroll-mt-20">
              <p className="text-center text-xs text-[#E6C27A]">
                ✨ Нажми на каждую карту, чтобы перевернуть её
              </p>

              {cards.map((c, idx) => (
                <div
                  key={`${c.name}-${idx}`}
                  className="lunea-card rounded-3xl p-5"
                >
                  <TarotCardVisual
                    name={c.name}
                    arcana={c.arcana}
                    position={c.position}
                    meaning={c.meaning}
                    loveHint={c.loveHint}
                    loveLabel={
                      selectedSpread === 'daily_advice'
                        ? 'Подробный разбор:'
                        : isCustomSpread
                          ? 'В твоём вопросе:'
                          : 'В чувствах:'
                    }
                    size="md"
                    initiallyFlipped={false}
                  />
                </div>
              ))}

              <div className="lunea-card rounded-2xl p-4 space-y-3">
                <h3 className="text-base font-semibold text-[#E6C27A]">
                  {cards.length > 1
                    ? `Итог в связке: ${spreadTitle}`
                    : `Итог: ${spreadTitle}`}
                </h3>
                <p className="text-sm text-[#F7F5F0] leading-relaxed whitespace-pre-line">
                  {synthesis}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    const cardNames = cards
                      .map((c) => `${c.position}: ${c.name}`)
                      .join(', ');
                    const msg = [
                      `Давай обсудим мой расклад Таро «${spreadTitle}».`,
                      question.trim() ? `Мой вопрос: ${question.trim()}` : '',
                      cardNames ? `Выпавшие карты: ${cardNames}.` : '',
                      `Итог расклада: ${synthesis}`,
                      'Помоги мне глубже понять, как применить этот совет в моей ситуации.',
                    ]
                      .filter(Boolean)
                      .join('\n');
                    onDiscussInChat(msg);
                  }}
                  className="w-full mt-1 py-3 rounded-xl bg-[#D98A9C]/20 border border-[#D98A9C]/40 text-xs font-medium text-[#F7F5F0]"
                >
                  💬 Обсудить расклад в чате с LUNÉA
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const refLink = `https://t.me/BatLuneabot?startapp=${user.referral_code || `ref_${user.telegram_id}`}`;
                    const cardNames = cards.map((c) => c.card).filter(Boolean).join(', ');
                    const text = `Мне только что выпал расклад в LUNÉA 🔮 (${cardNames || 'Таро'}) — попадание в точку! Зайди по моей ссылке, нам обеим дадут по +2 бесплатных разбора ✨`;
                    const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(refLink)}&text=${encodeURIComponent(text)}`;
                    const tg = (window as unknown as {
                      Telegram?: { WebApp?: { openTelegramLink?: (url: string) => void } };
                    }).Telegram?.WebApp;
                    if (tg?.openTelegramLink) tg.openTelegramLink(shareUrl);
                    else window.open(shareUrl, '_blank');
                  }}
                  className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-medium text-[#F7F5F0]"
                >
                  💌 Поделиться раскладом (+2 разбора)
                </button>
              </div>
            </section>
          )}
        </div>
      )}

      {section === 'astro' && (
        <div className="space-y-4">
          <form
            onSubmit={handleCalculateNatal}
            className="lunea-card rounded-2xl p-4 space-y-3"
          >
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#0B0D1E] border border-white/10">
              <button
                type="button"
                disabled={natalLoading}
                onClick={() => {
                  setAstroMode('self');
                  setNatalError('');
                }}
                className={`py-2 rounded-lg text-xs font-medium transition-all ${
                  astroMode === 'self'
                    ? 'bg-[#E6C27A]/20 text-[#E6C27A] border border-[#E6C27A]/40'
                    : 'text-[#9DA3C2]'
                }`}
              >
                ✨ Моя карта
              </button>
              <button
                type="button"
                disabled={natalLoading}
                onClick={() => {
                  setAstroMode('other');
                  setNatalError('');
                }}
                className={`py-2 rounded-lg text-xs font-medium transition-all ${
                  astroMode === 'other'
                    ? 'bg-[#E6C27A]/20 text-[#E6C27A] border border-[#E6C27A]/40'
                    : 'text-[#9DA3C2]'
                }`}
              >
                👤 Другой человек
              </button>
            </div>

            <PersonDataFields
              name={astroMode === 'self' ? selfName : otherName}
              onNameChange={(v) =>
                astroMode === 'self' ? setSelfName(v) : setOtherName(v)
              }
              nameLabel={astroMode === 'self' ? 'Твоё имя' : 'Имя человека'}
              namePlaceholder={
                astroMode === 'self' ? 'Например, Аня' : 'Например, Артём или Маша'
              }
              birthDate={astroMode === 'self' ? selfBirthDate : otherBirthDate}
              onBirthDateChange={(v) =>
                astroMode === 'self' ? setSelfBirthDate(v) : setOtherBirthDate(v)
              }
              birthTime={astroMode === 'self' ? selfBirthTime : otherBirthTime}
              onBirthTimeChange={(v) =>
                astroMode === 'self' ? setSelfBirthTime(v) : setOtherBirthTime(v)
              }
              birthCity={astroMode === 'self' ? selfBirthCity : otherBirthCity}
              onBirthCityChange={(v) =>
                astroMode === 'self' ? setSelfBirthCity(v) : setOtherBirthCity(v)
              }
              requiredName
              requiredDate
              disabled={natalLoading}
              compact
            />

            {natalError && (
              <p className="text-xs text-[#D98A9C]">{natalError}</p>
            )}

            <button
              type="submit"
              disabled={natalLoading}
              className="w-full py-3.5 rounded-2xl lunea-gold-btn text-xs disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {natalLoading ? (
                <>
                  <span className="w-4 h-4 rounded-full border-2 border-[#0B0D1E]/30 border-t-[#0B0D1E] animate-spin" />
                  <span>Строю натальную карту...</span>
                </>
              ) : activeChart ? (
                'Пересчитать натальную карту ✨'
              ) : (
                'Построить полную натальную карту ✨'
              )}
            </button>
          </form>

          {natalLoading && (
            <section className="lunea-card rounded-2xl p-5 text-center space-y-3 border border-[#E6C27A]/30">
              <div className="relative w-12 h-12 mx-auto flex items-center justify-center">
                <div className="absolute inset-0 rounded-full border-2 border-[#E6C27A]/20 border-t-[#E6C27A] animate-spin" />
                <span className="text-lg">✨</span>
              </div>

              <div className="space-y-1">
                <p className="text-sm font-medium text-[#F7F5F0] animate-pulse">
                  {NATAL_LOADING_STEPS[natalLoadingStep]}
                </p>
                <p className="text-xs text-[#9DA3C2]">
                  Глубокий разбор 7 сфер · обычно 10–20 секунд
                </p>
              </div>

              <div className="w-full h-1.5 rounded-full bg-[#0B0D1E] overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#E6C27A] to-[#D98A9C] transition-all duration-700"
                  style={{
                    width: `${
                      ((natalLoadingStep + 1) / NATAL_LOADING_STEPS.length) * 90
                    }%`,
                  }}
                />
              </div>
            </section>
          )}

          {activeChart && !natalLoading && (
            <section className="space-y-3">
              <div className="lunea-card rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-semibold text-[#F7F5F0]">
                    Карта: {activeChart.person_name}
                  </h3>
                  <span className="text-[11px] text-[#9DA3C2]">
                    {activeChart.birth_date}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-xl bg-[#0B0D1E]/85 border border-[#E6C27A]/25 p-2.5 text-center">
                    <p className="text-[10px] text-[#9DA3C2]">☀️ Солнце</p>
                    <p className="text-xs font-semibold text-[#E6C27A] mt-0.5">
                      {activeChart.sun_sign}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#0B0D1E]/85 border border-[#E6C27A]/25 p-2.5 text-center">
                    <p className="text-[10px] text-[#9DA3C2]">🌙 Луна</p>
                    <p className="text-xs font-semibold text-[#F7F5F0] mt-0.5">
                      {activeChart.moon_sign}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#0B0D1E]/85 border border-[#E6C27A]/25 p-2.5 text-center">
                    <p className="text-[10px] text-[#9DA3C2]">⬆️ Асцендент</p>
                    <p className="text-xs font-semibold text-[#D98A9C] mt-0.5 leading-tight">
                      {activeChart.ascendant_sign}
                    </p>
                  </div>
                </div>

                {activeChart.wheel && (
                  <NatalChartWheel
                    wheel={activeChart.wheel}
                    personName={activeChart.person_name}
                  />
                )}

                <p className="text-sm text-[#F7F5F0] leading-relaxed">
                  {activeChart.short_summary}
                </p>

                <button
                  type="button"
                  onClick={() => {
                    const msg = [
                      `Давай обсудим натальную карту (${activeChart.person_name}).`,
                      `Большая тройка: Солнце — ${activeChart.sun_sign}, Луна — ${activeChart.moon_sign}, Асцендент — ${activeChart.ascendant_sign}.`,
                      `Краткий портрет: ${activeChart.short_summary}`,
                      'Расскажи подробнее, на что важнее всего опереться по этой карте.',
                    ]
                      .filter(Boolean)
                      .join('\n');
                    onDiscussInChat(msg);
                  }}
                  className="w-full py-3 rounded-xl bg-[#D98A9C]/20 border border-[#D98A9C]/40 text-xs font-medium text-[#F7F5F0]"
                >
                  💬 Обсудить карту в чате с LUNÉA
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const refLink = `https://t.me/BatLuneabot?startapp=${user.referral_code || `ref_${user.telegram_id}`}`;
                    const text = 'Сделала разбор натальной карты в LUNÉA ✨ Очень точно попало в характер и отношения. Зайди по моей ссылке — нам обеим дадут по +2 бесплатных разбора 🌙';
                    const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(refLink)}&text=${encodeURIComponent(text)}`;
                    const tg = (window as unknown as {
                      Telegram?: { WebApp?: { openTelegramLink?: (url: string) => void } };
                    }).Telegram?.WebApp;
                    if (tg?.openTelegramLink) tg.openTelegramLink(shareUrl);
                    else window.open(shareUrl, '_blank');
                  }}
                  className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-medium text-[#F7F5F0]"
                >
                  💌 Поделиться результатом (+2 разбора)
                </button>
              </div>

              <div className="space-y-2">
                {activeChart.chapters && activeChart.chapters.length > 0 ? (
                <NatalChartChapters
                  chart={activeChart}
                  onDiscussInChat={onDiscussInChat}
                />
              ) : (
                activeChart.sections.map((sec) => {
                  const isOpen = Boolean(expandedIds[sec.id]);
                  return (
                    <div
                      key={sec.id}
                      className="lunea-card rounded-2xl overflow-hidden border border-white/10"
                    >
                      <button
                        type="button"
                        onClick={() => toggleSection(sec.id)}
                        className="w-full p-4 flex items-center justify-between gap-3 text-left"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span className="text-lg shrink-0 mt-0.5">
                            {sec.emoji}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#F7F5F0]">
                              {sec.title}
                            </p>
                            <p className="text-xs text-[#9DA3C2] mt-0.5">
                              {sec.subtitle}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`text-xs text-[#E6C27A] shrink-0 transition-transform duration-200 ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                        >
                          ▼
                        </span>
                      </button>

                      {isOpen && (
                        <div className="px-4 pb-4 pt-2 border-t border-white/10">
                          <p className="text-sm text-[#F7F5F0] leading-relaxed whitespace-pre-line">
                            {sec.content}
                          </p>
                        </div>
                      )}
                    </div>
                  );
                }))}
              </div>
            </section>
          )}
        </div>
      )}

      {section === 'matrix' && (
        <DestinyMatrixSection
          user={user}
          onUserUpdate={onUserUpdate}
          onOpenPaywall={onOpenPaywall}
          onDiscussInChat={onDiscussInChat}
        />
      )}
    </div>
  );
}