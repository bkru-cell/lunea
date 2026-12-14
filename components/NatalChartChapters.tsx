'use client';

import React, { useState } from 'react';
import { NatalChartResult } from '@/app/api/astro/natal/route';

interface NatalChartChaptersProps {
  chart: NatalChartResult;
  onDiscussInChat?: (prompt: string) => void;
}

export default function NatalChartChapters({
  chart,
  onDiscussInChat,
}: NatalChartChaptersProps) {
  const [openChapters, setOpenChapters] = useState<Record<string, boolean>>({});
  const [openItems, setOpenItems] = useState<Record<string, boolean>>({});
  const [showTable, setShowTable] = useState(false);

  const chapters = Array.isArray(chart.chapters) ? chart.chapters : [];

  return (
    <div className="space-y-2.5">
      {/* Сворачиваемая таблица всех планет, узлов, Лилит, Селены и Парса Фортуны */}
      {chart.wheel?.planets && chart.wheel.planets.length > 0 && (
        <div className="lunea-card rounded-2xl overflow-hidden border border-[#E6C27A]/25">
          <button
            type="button"
            onClick={() => setShowTable((prev) => !prev)}
            className="w-full px-4 py-3 flex items-center justify-between text-left"
          >
            <div>
              <p className="text-xs font-semibold text-[#E6C27A]">
                🪐 Таблица всех планет, узлов, Лилит и Селены
              </p>
              <p className="text-[10px] text-[#9DA3C2] mt-0.5">
                Точные градусы, дома и ретроградность
              </p>
            </div>
            <span className="text-xs text-[#E6C27A]">{showTable ? '▲' : '▼'}</span>
          </button>

          {showTable && (
            <div className="px-3 pb-3 border-t border-white/10 pt-2 space-y-1">
              {chart.wheel.planets.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between text-[11px] py-1.5 px-2 rounded-lg bg-[#0B0D1E]/60"
                >
                  <span className="text-[#F7F5F0] font-medium">
                    {p.symbol} {p.name}
                    {p.retrograde && p.id !== 'rahu' && p.id !== 'ketu' && (
                      <span className="ml-1 text-[10px] text-[#D98A9C]">R</span>
                    )}
                  </span>
                  <span className="text-[#9DA3C2]">
                    <span className="text-[#E6C27A]">{p.sign} {p.degreeInSign}°</span>
                    {p.house ? ` · ${p.house} дом` : ''}
                  </span>
                </div>
              ))}
              {onDiscussInChat && (
                <button
                  type="button"
                  onClick={() => {
                    const list = chart.wheel!.planets
                      .map((p) => `${p.name}: ${p.sign} ${p.degreeInSign}°${p.house ? ` (${p.house} дом)` : ''}${p.retrograde && p.id !== 'rahu' && p.id !== 'ketu' ? ' R' : ''}`)
                      .join('; ');
                    onDiscussInChat(
                      `Посмотри на полную таблицу моей натальной карты (${chart.person_name}): ${list}. Расскажи подробнее про самые интересные положения или те дома, которые я спрошу!`
                    );
                  }}
                  className="w-full mt-2 py-2 px-3 rounded-xl bg-[#E6C27A]/12 border border-[#E6C27A]/35 text-[11px] text-[#E6C27A] text-center"
                >
                  💬 Спросить подружку про любую планету или дом →
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* 6 глав со свёрнутыми подпунктами */}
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
                            {item.content}
                          </p>
                          {onDiscussInChat && (
                            <button
                              type="button"
                              onClick={() => {
                                const prompt = [
                                  `Дополни, пожалуйста, подробнее пункт «${item.title}» по натальной карте (${chart.person_name}).`,
                                  `Точное положение: ${item.meta}.`,
                                  `Краткий разбор: ${item.content.slice(0, 350)}`,
                                  'Расскажи подробнее, как это проявляется в жизни и на что обратить внимание.',
                                ].join('\n');
                                onDiscussInChat(prompt);
                              }}
                              className="w-full py-2 px-3 rounded-xl bg-[#E6C27A]/12 border border-[#E6C27A]/35 text-[11px] text-[#E6C27A] hover:border-[#E6C27A] transition-colors text-center"
                            >
                              💬 Подружка дополнит по твоей карте →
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