'use client';

import React, { useState } from 'react';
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
  const [spreadTitle, setSpreadTitle] = useState('');
  const [cards, setCards] = useState<DrawnCardItem[]>([]);
  const [synthesis, setSynthesis] = useState('');

  const handleDrawSpread = async () => {
    setLoading(true);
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
                    onClick={() => setSelectedSpread(sp.key)}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      active
                        ? 'bg-[#E6C27A]/15 border-[#E6C27A]'
                        : 'bg-[#0B0D1E]/70 border-white/10'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold text-[#F7F5F0]">
                        {sp.title}
                      </span>
                      <span className="text-[10px] text-[#E6C27A]">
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

            <div>
              <label className="block text-xs text-[#9DA3C2] mb-1">
                Твой вопрос картам (необязательно)
              </label>
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Например: стоит ли первой писать после паузы?"
                className="w-full rounded-xl bg-[#0B0D1E] border border-[#E6C27A]/20 px-3 py-2.5 text-xs text-[#F7F5F0]"
              />
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={handleDrawSpread}
              className="w-full py-3.5 rounded-2xl lunea-gold-btn text-xs disabled:opacity-50"
            >
              {loading ? 'Выкладываю карты...' : 'Вытянуть карты ✨'}
            </button>
          </section>

          {cards.length > 0 && (
            <section className="space-y-3">
              <div className="lunea-card rounded-2xl p-4 space-y-2">
                <h3 className="text-sm font-semibold text-[#E6C27A]">
                  {spreadTitle}
                </h3>
                <p className="text-xs text-[#F7F5F0] leading-relaxed">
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
                    <strong>В чувствах:</strong> {c.loveHint}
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
