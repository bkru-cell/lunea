'use client';

import React, { useEffect, useState } from 'react';
import { SpreadKey } from '@/app/api/tarot/route';
import { UserMemory, UserProfile } from '@/types/lunea';

interface TarotAstroScreenProps {
  user: UserProfile;
  memory: UserMemory | null;
  onMemoryUpdate: (m: UserMemory) => void;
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

const CUSTOM_QUESTION_EXAMPLES = [
  'Что сейчас тормозит мой рост в работе и на что опереться?',
  'Как мне лучше поступить в этой ситуации, чтобы не жалеть?',
  'На что важно обратить внимание в ближайшие 2 недели?',
];

const TAROT_LOADING_STEPS = [
  'Тасую колоду и настраиваюсь на твой запрос...',
  'Вытягиваю карты по позициям расклада...',
  'Связываю символы карт с твоим контекстом...',
  'Собираю цельный ответ и практический ориентир...',
];

export default function TarotAstroScreen({
  user,
  memory,
  onMemoryUpdate,
}: TarotAstroScreenProps) {
  const [section, setSection] = useState<'tarot' | 'astro'>('tarot');
  const [selectedSpread, setSelectedSpread] = useState<SpreadKey>('between_us');
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0);
  const [spreadTitle, setSpreadTitle] = useState('');
  const [cards, setCards] = useState<DrawnCardItem[]>([]);
  const [synthesis, setSynthesis] = useState('');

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

  const isCustomSpread = selectedSpread === 'custom_question';
  const canSubmit = !loading && (!isCustomSpread || question.trim().length > 0);

  const handleDrawSpread = async () => {
    if (!canSubmit) return;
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
          userName: user.display_name || user.first_name || 'подруга',
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setSpreadTitle(data.spreadTitle);
        setCards(data.cards || []);
        setSynthesis(data.synthesis || '');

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

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[#141833] border border-[#E6C27A]/15">
        <button
          type="button"
          onClick={() => setSection('tarot')}
          className={`py-2.5 rounded-xl text-xs font-medium ${
            section === 'tarot' ? 'lunea-gold-btn' : 'text-[#9DA3C2]'
          }`}
        >
          🔮 Расклады Таро
        </button>
        <button
          type="button"
          onClick={() => setSection('astro')}
          className={`py-2.5 rounded-xl text-xs font-medium ${
            section === 'astro' ? 'lunea-gold-btn' : 'text-[#9DA3C2]'
          }`}
        >
          ✨ Натальная карта
        </button>
      </div>

      {section === 'tarot' && (
        <div className="space-y-4">
          <section className="lunea-card rounded-2xl p-4 space-y-3">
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
                    onClick={() => setSelectedSpread(sp.key)}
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
                <p className="text-[11px] text-[#9DA3C2] leading-relaxed">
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
                      className="text-left text-[10px] px-2.5 py-1 rounded-lg bg-[#141833] border border-white/10 text-[#F5DFB0] hover:border-[#E6C27A]/50"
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
                className="w-full rounded-xl bg-[#0B0D1E] border border-[#E6C27A]/20 px-3 py-2.5 text-xs text-[#F7F5F0] focus:outline-none focus:border-[#E6C27A] disabled:opacity-60"
              />
            </div>

            <button
              type="button"
              disabled={!canSubmit}
              onClick={handleDrawSpread}
              className="w-full py-3.5 rounded-2xl lunea-gold-btn text-xs disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <span className="w-4 h-4 rounded-full border-2 border-[#0B0D1E]/30 border-t-[#0B0D1E] animate-spin" />
                  <span>Выкладываю карты...</span>
                </>
              ) : (
                'Вытянуть карты ✨'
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
                <p className="text-xs font-medium text-[#F7F5F0] animate-pulse">
                  {TAROT_LOADING_STEPS[loadingStep]}
                </p>
                <p className="text-[11px] text-[#9DA3C2]">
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
            <section className="space-y-3">
              <div className="lunea-card rounded-2xl p-4 space-y-2">
                <h3 className="text-sm font-semibold text-[#E6C27A]">
                  {spreadTitle}
                </h3>
                <p className="text-xs text-[#F7F5F0] leading-relaxed whitespace-pre-line">
                  {synthesis}
                </p>
              </div>

              {cards.map((c, idx) => (
                <div
                  key={`${c.name}-${idx}`}
                  className="lunea-card rounded-2xl p-4 space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] uppercase tracking-wider text-[#D98A9C]">
                      {c.position}
                    </span>
                    <span className="text-[10px] text-[#9DA3C2]">
                      {c.arcana}
                    </span>
                  </div>
                  <h4 className="text-base font-semibold text-[#E6C27A]">
                    ✦ {c.name}
                  </h4>
                  <p className="text-xs text-[#F7F5F0] leading-relaxed">
                    {c.meaning}
                  </p>
                  <p className="text-xs text-[#F5DFB0] leading-relaxed">
                    <strong>
                      {isCustomSpread ? 'В твоём вопросе:' : 'В чувствах:'}
                    </strong>{' '}
                    {c.loveHint}
                  </p>
                </div>
              ))}
            </section>
          )}
        </div>
      )}

      {section === 'astro' && (
        <section className="lunea-card rounded-2xl p-4 space-y-3">
          <h2 className="text-base font-semibold text-[#F7F5F0]">
            Твой астро-портрет
          </h2>
          <div className="rounded-xl bg-[#0B0D1E]/80 border border-[#E6C27A]/20 p-3.5 space-y-1.5">
            <p className="text-xs text-[#E6C27A] font-medium">
              {memory?.astro_summary?.sun ||
                'Солнечный знак уточняется по дате рождения'}
            </p>
            <p className="text-xs text-[#9DA3C2]">
              Дата рождения: {user.birth_date || 'не указана'}
              {user.birth_time ? ` · Время: ${user.birth_time}` : ''}
              {user.birth_city ? ` · Город: ${user.birth_city}` : ''}
            </p>
          </div>
          <p className="text-xs text-[#F7F5F0] leading-relaxed">
            Твоё Солнце задаёт базовый внутренний стержень, а дата и место
            рождения помогают LUNÉA учитывать твой ритм в разборах отношений и
            совместимости.
          </p>
        </section>
      )}
    </div>
  );
}