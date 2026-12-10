'use client';

import React, { useEffect, useState } from 'react';

interface TarotCardVisualProps {
  name: string;
  arcana?: string;
  position?: string;
  meaning: string;
  loveHint?: string;
  loveLabel?: string;
  advice?: string;
  size?: 'lg' | 'md';
  initiallyFlipped?: boolean;
  onFlip?: () => void;
}

function getCardVisualMeta(name: string): {
  symbol: string;
  roman: string;
  glow: string;
} {
  const n = (name || '').toLowerCase();
  if (n.includes('шут') || n.includes('дурак'))
    return { symbol: '🦋', roman: '0', glow: 'from-[#E6C27A]/25 to-[#8B9FE8]/20' };
  if (n.includes('маг'))
    return { symbol: '🪄', roman: 'I', glow: 'from-[#E6C27A]/30 to-[#D98A9C]/20' };
  if (n.includes('жрица'))
    return { symbol: '🌙', roman: 'II', glow: 'from-[#8B9FE8]/30 to-[#E6C27A]/20' };
  if (n.includes('императриц'))
    return { symbol: '🌸', roman: 'III', glow: 'from-[#D98A9C]/30 to-[#E6C27A]/20' };
  if (n.includes('император'))
    return { symbol: '👑', roman: 'IV', glow: 'from-[#E6C27A]/30 to-[#C87D55]/20' };
  if (n.includes('иерофант') || n.includes('жрец'))
    return { symbol: '🗝️', roman: 'V', glow: 'from-[#E6C27A]/25 to-[#9DA3C2]/20' };
  if (n.includes('влюблён') || n.includes('влюблен'))
    return { symbol: '💞', roman: 'VI', glow: 'from-[#D98A9C]/35 to-[#E6C27A]/25' };
  if (n.includes('колесниц'))
    return { symbol: '☄️', roman: 'VII', glow: 'from-[#E6C27A]/30 to-[#8B9FE8]/25' };
  if (n.includes('сил'))
    return { symbol: '🦁', roman: 'VIII', glow: 'from-[#E6C27A]/35 to-[#D98A9C]/20' };
  if (n.includes('отшельник'))
    return { symbol: '🕯️', roman: 'IX', glow: 'from-[#E6C27A]/25 to-[#6E78A8]/25' };
  if (n.includes('колесо'))
    return { symbol: '☸️', roman: 'X', glow: 'from-[#E6C27A]/30 to-[#8B9FE8]/20' };
  if (n.includes('справедлив'))
    return { symbol: '⚖️', roman: 'XI', glow: 'from-[#E6C27A]/25 to-[#9DA3C2]/25' };
  if (n.includes('повешен'))
    return { symbol: '⏳', roman: 'XII', glow: 'from-[#8B9FE8]/30 to-[#9DA3C2]/20' };
  if (n.includes('смерт'))
    return { symbol: '🥀', roman: 'XIII', glow: 'from-[#9DA3C2]/30 to-[#D98A9C]/20' };
  if (n.includes('умерен'))
    return { symbol: '🕊️', roman: 'XIV', glow: 'from-[#8B9FE8]/30 to-[#E6C27A]/25' };
  if (n.includes('дьявол'))
    return { symbol: '⛓️', roman: 'XV', glow: 'from-[#D98A9C]/35 to-[#6E78A8]/25' };
  if (n.includes('башн'))
    return { symbol: '⚡', roman: 'XVI', glow: 'from-[#E6C27A]/35 to-[#D98A9C]/25' };
  if (n.includes('звезд'))
    return { symbol: '⭐', roman: 'XVII', glow: 'from-[#E6C27A]/35 to-[#8B9FE8]/30' };
  if (n.includes('лун'))
    return { symbol: '🌕', roman: 'XVIII', glow: 'from-[#8B9FE8]/35 to-[#D98A9C]/20' };
  if (n.includes('солнц'))
    return { symbol: '☀️', roman: 'XIX', glow: 'from-[#E6C27A]/40 to-[#F5DFB0]/25' };
  if (n.includes('суд'))
    return { symbol: '🎺', roman: 'XX', glow: 'from-[#E6C27A]/30 to-[#8B9FE8]/25' };
  if (n.includes('мир'))
    return { symbol: '🌍', roman: 'XXI', glow: 'from-[#E6C27A]/30 to-[#8B9FE8]/25' };
  if (n.includes('кубк') || n.includes('чаш'))
    return { symbol: '🏆', roman: 'КУБКИ', glow: 'from-[#D98A9C]/30 to-[#8B9FE8]/20' };
  if (n.includes('меч'))
    return { symbol: '⚔️', roman: 'МЕЧИ', glow: 'from-[#9DA3C2]/30 to-[#8B9FE8]/20' };
  if (n.includes('жезл'))
    return { symbol: '🔥', roman: 'ЖЕЗЛЫ', glow: 'from-[#E6C27A]/35 to-[#D98A9C]/25' };
  if (n.includes('пентакл'))
    return { symbol: '🪙', roman: 'ПЕНТАКЛИ', glow: 'from-[#E6C27A]/35 to-[#6E9E84]/20' };
  return { symbol: '✨', roman: '✦', glow: 'from-[#E6C27A]/30 to-[#D98A9C]/20' };
}

export default function TarotCardVisual({
  name,
  arcana,
  position,
  meaning,
  loveHint,
  loveLabel = 'В отношениях:',
  advice,
  size = 'lg',
  initiallyFlipped = false,
  onFlip,
}: TarotCardVisualProps) {
  const [entered, setEntered] = useState(initiallyFlipped);
  const [flipped, setFlipped] = useState(initiallyFlipped);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    setFlipped(initiallyFlipped);
    setExpanded(false);
    const enterTimer = setTimeout(() => setEntered(true), 40);
    return () => clearTimeout(enterTimer);
  }, [name, initiallyFlipped]);

  const handleCardClick = () => {
    if (!flipped) {
      setFlipped(true);
      onFlip?.();
      return;
    }
    setExpanded((prev) => !prev);
  };

  const meta = getCardVisualMeta(name);
  const cardDimensions = size === 'lg' ? 'w-56 h-80' : 'w-48 h-72';

  return (
    <div className="flex flex-col items-center space-y-3.5 w-full">
      {position && (
        <span className="text-[11px] uppercase tracking-[0.2em] text-[#D98A9C] font-medium">
          {position}
        </span>
      )}

      <div
        className={`transition-all duration-700 ease-out ${
          entered
            ? 'opacity-100 translate-y-0 scale-100'
            : 'opacity-0 translate-y-6 scale-95'
        }`}
        style={{ perspective: '1200px' }}
      >
        <div
          onClick={handleCardClick}
          className={`relative cursor-pointer transition-transform duration-700 ease-out ${cardDimensions} ${
            !flipped ? 'hover:-translate-y-1 active:scale-95' : ''
          }`}
          style={{
            transformStyle: 'preserve-3d',
            transform: flipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
          }}
        >
          {/* Рубашка карты (видна до нажатия, с мягкой анимацией «Переверни меня») */}
          <div
            className={`absolute inset-0 rounded-[22px] border bg-gradient-to-b from-[#20275C] via-[#131738] to-[#0B0D1E] p-3 shadow-2xl transition-shadow duration-500 ${
              !flipped
                ? 'border-[#E6C27A]/80 shadow-[#E6C27A]/25'
                : 'border-[#E6C27A]/45 shadow-black/60'
            }`}
            style={{ backfaceVisibility: 'hidden' }}
          >
            {/* Мягкое пульсирующее свечение вокруг рубашки */}
            {!flipped && (
              <div className="pointer-events-none absolute -inset-0.5 rounded-[22px] border border-[#E6C27A]/50 animate-pulse" />
            )}

            <div className="relative w-full h-full rounded-2xl border border-[#E6C27A]/35 flex flex-col items-center justify-between py-4 px-2">
              <span className="text-xs text-[#E6C27A]/75 tracking-[0.3em]">
                ✦ ✦ ✦
              </span>

              <div className="relative flex items-center justify-center">
                <div className="absolute w-24 h-24 rounded-full bg-[#E6C27A]/10 animate-ping [animation-duration:2.6s]" />
                <div className="relative w-20 h-20 rounded-full border border-[#E6C27A]/40 bg-[#E6C27A]/10 flex items-center justify-center">
                  <span className="text-4xl">🌙</span>
                </div>
              </div>

              <div className="space-y-1 text-center">
                <span className="inline-block px-3 py-1 rounded-full bg-[#E6C27A]/15 border border-[#E6C27A]/45 text-[10px] font-medium text-[#E6C27A] animate-pulse">
                  Нажми, чтобы перевернуть ✨
                </span>
              </div>
            </div>
          </div>

          {/* Лицевая сторона карты Таро */}
          <div
            className="absolute inset-0 rounded-[22px] border border-[#E6C27A]/70 bg-gradient-to-b from-[#1E2452] via-[#111532] to-[#090B1A] p-3 shadow-2xl shadow-[#E6C27A]/15"
            style={{
              backfaceVisibility: 'hidden',
              transform: 'rotateY(180deg)',
            }}
          >
            <div className="relative w-full h-full rounded-2xl border border-[#E6C27A]/35 overflow-hidden flex flex-col items-center justify-between py-3.5 px-3 text-center">
              <div
                className={`pointer-events-none absolute inset-0 bg-gradient-to-b ${meta.glow} opacity-60`}
              />

              <div className="relative z-10 flex items-center justify-between w-full text-[10px] text-[#E6C27A]/80 px-1">
                <span>✦</span>
                <span className="tracking-[0.2em] uppercase font-medium">
                  {meta.roman}
                </span>
                <span>✦</span>
              </div>

              <div className="relative z-10 flex items-center justify-center my-auto">
                <svg
                  viewBox="0 0 140 140"
                  className="w-32 h-32 text-[#E6C27A]/35"
                  fill="none"
                >
                  <circle
                    cx="70"
                    cy="70"
                    r="56"
                    stroke="currentColor"
                    strokeWidth="1"
                    strokeDasharray="3 4"
                  />
                  <circle
                    cx="70"
                    cy="70"
                    r="42"
                    stroke="currentColor"
                    strokeWidth="1"
                  />
                  <path
                    d="M70 8 L74 24 L70 20 L66 24 Z M70 132 L74 116 L70 120 L66 116 Z M8 70 L24 66 L20 70 L24 74 Z M132 70 L116 66 L120 70 L116 74 Z"
                    fill="currentColor"
                  />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="text-5xl drop-shadow-[0_0_18px_rgba(230,194,122,0.55)]">
                    {meta.symbol}
                  </span>
                </div>
              </div>

              <div className="relative z-10 w-full pt-2 border-t border-[#E6C27A]/25 space-y-0.5">
                <p className="text-sm font-semibold text-[#F7F5F0] leading-tight">
                  {name}
                </p>
                {arcana && (
                  <p className="text-[10px] text-[#E6C27A]/80">{arcana}</p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Кнопка «Пояснение» появляется после того, как карта перевёрнута */}
      {flipped && (
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="w-full max-w-[260px] py-2.5 px-4 rounded-xl bg-[#0B0D1E]/90 border border-[#E6C27A]/35 text-xs font-medium text-[#E6C27A] flex items-center justify-center gap-2 hover:border-[#E6C27A] transition-colors"
        >
          <span>{expanded ? 'Скрыть пояснение' : 'Пояснение карты'}</span>
          <span
            className={`text-[10px] transition-transform duration-200 ${
              expanded ? 'rotate-180' : ''
            }`}
          >
            ▼
          </span>
        </button>
      )}

      {flipped && expanded && (
        <div className="w-full rounded-2xl bg-[#0B0D1E]/85 border border-white/10 p-4 text-left space-y-2.5">
          <p className="text-xs text-[#F7F5F0] leading-relaxed whitespace-pre-line">
            {meaning}
          </p>
          {loveHint && (
            <p className="text-xs text-[#D98A9C] leading-relaxed whitespace-pre-line">
              <strong>{loveLabel}</strong> {loveHint}
            </p>
          )}
          {advice && (
            <div className="pt-2 border-t border-white/10 text-xs text-[#F5DFB0] leading-relaxed">
              <strong>Совет дня:</strong> {advice}
            </div>
          )}
        </div>
      )}
    </div>
  );
}