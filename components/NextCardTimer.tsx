'use client';

import { useEffect, useState } from 'react';

function getTimeLeftToUtcMidnight() {
  const now = new Date();
  const nextUtcMidnight = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0
  );
  const diffSec = Math.max(0, Math.floor((nextUtcMidnight - now.getTime()) / 1000));
  const h = String(Math.floor(diffSec / 3600)).padStart(2, '0');
  const m = String(Math.floor((diffSec % 3600) / 60)).padStart(2, '0');
  const s = String(diffSec % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export function NextCardTimer() {
  const [timeLeft, setTimeLeft] = useState<string>('');

  useEffect(() => {
    setTimeLeft(getTimeLeftToUtcMidnight());
    const id = setInterval(() => {
      setTimeLeft(getTimeLeftToUtcMidnight());
    }, 1000);
    return () => clearInterval(id);
  }, []);

  if (!timeLeft) return null;

  return (
    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.04] border border-white/10 text-[11px] text-[#9DA3C2]">
      <span className="w-1.5 h-1.5 rounded-full bg-[#E6C27A]/80" />
      <span>Новая карта через</span>
      <span className="font-mono tabular-nums text-[#E6C27A]">{timeLeft}</span>
    </div>
  );
}