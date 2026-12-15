'use client';

import React, { useState } from 'react';
import {
  CompatibilityChapter,
  CompatibilitySubItem,
  SynastryAspect,
} from '@/app/api/relations/compatibility/route';

interface CompatibilityChaptersProps {
  pairTitle: string;
  score: number;
  chapters: CompatibilityChapter[];
  synastryAspects?: SynastryAspect[];
  onDiscussInChat?: (prompt: string) => void;
}

function getSafeItemText(item: CompatibilitySubItem): string {
  const raw = item as CompatibilitySubItem & {
    text?: string;
    description?: string;
    analysis?: string;
    summary?: string;
  };
  return (
    raw.content ||
    raw.text ||
    raw.description ||
    raw.analysis ||
    raw.summary ||
    ''
  ).trim();
}

export default function CompatibilityChapters({
  pairTitle,
  score,
  chapters,
  synastryAspects = [],
  onDiscussInChat,
}: CompatibilityChaptersProps) {
  const [openChapters, setOpenChapters] = useState<Record<string, boolean>>({});
  const [openItems, setOpenItems] = useState<Record<string, boolean>>({});
  const [showAspects, setShowAspects] = useState(false);

  return (
    <div className="space-y-2.5">
      {synastryAspects.length > 0 && (
        <div className="lunea-card rounded-2xl overflow-hidden border border-[#E6C27A]/25">
          <button
            type="button"
            onClick={() => setShowAspects((prev) => !prev)}
            className="w-full px-4 py-3 flex items-center justify-between text-left"
          >
            <div>
              <p className="text-xs font-semibold text-[#E6C27A]">
                🔮 Главные аспекты синастрии ({synastryAspects.length})
              </p>
              <p className="text-[10px] text-[#9DA3C2] mt-0.5">
                Реальные связки планет между вашими картами
              </p>
            </div>
            <span className="text-xs text-[#E6C27A]">{showAspects ? '▲' : '▼'}</span>
          </button>

          {showAspects && (
            <div className="px-3 pb-3 border-t border-white/10 pt-2 space-y-1.5">
              {synastryAspects.map((a, idx) => (
                <div
                  key={`${a.p1}-${a.p2}-${idx}`}
                  className="flex items-center justify-between gap-2 text-[11px] py-1.5 px-2.5 rounded-lg bg-[#0B0D1E]/60"
                >
                  <span className="text-[#F7F5F0] truncate">
                    {a.p1} — {a.p2}
                  </span>
                  <span
                    className={`shrink-0 font-medium ${
                      a.harmonious ? 'text-[#62C38E]' : 'text-[#D98A9C]'
                    }`}
                  >
                    {a.label} ({a.orb}°)
                  </span>
                </div>
              ))}
              {onDiscussInChat && (
                <button
                  type="button"
                  onClick={() => {
                    const list = synastryAspects
                      .map((a) => `${a.p1} — ${a.label} — ${a.p2} (${a.orb}°)`)
                      .join('; ');
                    onDiscussInChat(
                      `Посмотри на реальные аспекты синастрии для пары ${pairTitle} (${score}%): ${list}. Расскажи подробнее про самые сильные и самые острые из них.`
                    );
                  }}
                  className="w-full mt-1 py-2 px-3 rounded-xl bg-[#E6C27A]/12 border border-[#E6C27A]/35 text-[11px] text-[#E6C27A] text-center"
                >
                  💬 Спросить подружку про эти аспекты →
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {chapters.map((chapter) => {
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
                {chapter.items.map((item) => {
                  const key = `${chapter.id}:${item.id}`;
                  const isItemOpen = Boolean(openItems[key]);
                  const itemText = getSafeItemText(item);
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
                          {item.meta && (
                            <p className="text-[10px] text-[#E6C27A]/85 mt-0.5">{item.meta}</p>
                          )}
                        </div>
                        <span className="text-[10px] text-[#9DA3C2] shrink-0">
                          {isItemOpen ? 'Свернуть' : 'Открыть'}
                        </span>
                      </button>

                      {isItemOpen && (
                        <div className="px-3 pb-3 pt-1 space-y-2.5 border-t border-white/5">
                          <p className="text-xs text-[#F7F5F0]/90 leading-relaxed whitespace-pre-line">
                            {itemText ||
                              'Пересчитай эту пару ещё раз — загрузится полный разбор этого пункта по вашим планетам.'}
                          </p>
                          {onDiscussInChat && (
                            <button
                              type="button"
                              onClick={() => {
                                const prompt = [
                                  `Дополни, пожалуйста, подробнее пункт «${item.title}» по совместимости пары ${pairTitle} (${score}%).`,
                                  `Данные этого пункта: ${item.meta}.`,
                                  itemText ? `Краткий разбор: ${itemText.slice(0, 350)}` : '',
                                  'Объясни подробнее, как это проявляется в реальной жизни и что поможет нашей паре.',
                                ]
                                  .filter(Boolean)
                                  .join('\n');
                                onDiscussInChat(prompt);
                              }}
                              className="w-full py-2 px-3 rounded-xl bg-[#E6C27A]/12 border border-[#E6C27A]/35 text-[11px] text-[#E6C27A] hover:border-[#E6C27A] transition-colors text-center"
                            >
                              💬 Подружка дополнит по вашей совместимости →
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
  );
}