'use client';

import React, { useRef, useState } from 'react';
import { NatalWheelData, WheelPlanet } from '@/lib/astro';

interface NatalChartWheelProps {
  wheel: NatalWheelData;
  personName: string;
}

const ZODIAC_GLYPHS = ['♈', '♉', '♊', '♋', '♌', '♍', '♎', '♏', '♐', '♑', '♒', '♓'];
const ZODIAC_COLORS = [
  '#E87A7A', // Овен (Огонь)
  '#7BC48D', // Телец (Земля)
  '#E6C27A', // Близнецы (Воздух)
  '#7BA7E8', // Рак (Вода)
  '#E87A7A', // Лев
  '#7BC48D', // Дева
  '#E6C27A', // Весы
  '#7BA7E8', // Скорпион
  '#E87A7A', // Стрелец
  '#7BC48D', // Козерог
  '#E6C27A', // Водолей
  '#7BA7E8', // Рыбы
];

const ASPECT_COLORS: Record<string, string> = {
  conjunction: '#E6C27A',
  sextile: '#67C6D6',
  trine: '#62C38E',
  square: '#E06B7D',
  opposition: '#E06B7D',
};

function normDeg(d: number): number {
  return ((d % 360) + 360) % 360;
}

// Перевод эклиптической долготы в координаты SVG (AC фиксирован слева на 180°, знаки идут против часовой)
function polarToXY(cx: number, cy: number, r: number, lon: number, rotationLon: number) {
  const angleDeg = 180 - (lon - rotationLon);
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

// Разводим близкие планеты по углу, чтобы символы не налезали друг на друга
function spreadPlanets(planets: WheelPlanet[], minGapDeg = 9): Array<WheelPlanet & { displayLon: number }> {
  const sorted = [...planets]
    .map((p) => ({ ...p, displayLon: p.lon }))
    .sort((a, b) => a.lon - b.lon);

  for (let pass = 0; pass < 6; pass++) {
    for (let i = 0; i < sorted.length; i++) {
      const nextIdx = (i + 1) % sorted.length;
      const a = sorted[i];
      const b = sorted[nextIdx];
      let diff = normDeg(b.displayLon - a.displayLon);
      if (diff > 180) diff = 360 - diff;
      if (diff < minGapDeg) {
        const push = (minGapDeg - diff) / 2;
        a.displayLon = normDeg(a.displayLon - push);
        b.displayLon = normDeg(b.displayLon + push);
      }
    }
  }
  return sorted;
}

export default function NatalChartWheel({ wheel, personName }: NatalChartWheelProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [downloading, setDownloading] = useState(false);

  const size = 420;
  const cx = size / 2;
  const cy = size / 2;
  const rOuter = 188;
  const rSignInner = 156;
  const rPlanet = 132;
  const rHouseNum = 95;
  const rAspect = 82;

  const rotationLon = wheel.hasExactTime && wheel.ascendantLon !== null ? wheel.ascendantLon : 0;
  const placedPlanets = spreadPlanets(wheel.planets);
  const planetById = Object.fromEntries(wheel.planets.map((p) => [p.id, p]));

  const handleDownloadPng = () => {
    const svgEl = svgRef.current;
    if (!svgEl || downloading) return;
    setDownloading(true);
    try {
      const serializer = new XMLSerializer();
      const svgStr = serializer.serializeToString(svgEl);
      const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        const scale = 2;
        const canvas = document.createElement('canvas');
        canvas.width = size * scale;
        canvas.height = size * scale;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#0B0D1E';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const pngUrl = canvas.toDataURL('image/png');
          const a = document.createElement('a');
          a.href = pngUrl;
          a.download = `lunea-natal-${personName.toLowerCase().replace(/\s+/g, '-')}.png`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
        }
        URL.revokeObjectURL(url);
        setDownloading(false);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        setDownloading(false);
      };
      img.src = url;
    } catch {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="rounded-2xl bg-[#0B0D1E]/95 border border-[#E6C27A]/25 p-2 flex flex-col items-center">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${size} ${size}`}
          className="w-full max-w-[340px] h-auto"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Фон */}
          <rect width={size} height={size} rx="20" fill="#0B0D1E" />

          {/* Кольца */}
          <circle cx={cx} cy={cy} r={rOuter} fill="#111530" stroke="#E6C27A" strokeOpacity="0.45" strokeWidth="1.2" />
          <circle cx={cx} cy={cy} r={rSignInner} fill="#0B0D1E" stroke="#E6C27A" strokeOpacity="0.4" strokeWidth="1" />
          <circle cx={cx} cy={cy} r={rAspect} fill="#0E1228" stroke="#E6C27A" strokeOpacity="0.35" strokeWidth="1" />

          {/* Деления по 30° и символы знаков зодиака */}
          {Array.from({ length: 12 }, (_, i) => {
            const lon = i * 30;
            const p1 = polarToXY(cx, cy, rSignInner, lon, rotationLon);
            const p2 = polarToXY(cx, cy, rOuter, lon, rotationLon);
            const mid = polarToXY(cx, cy, (rOuter + rSignInner) / 2, lon + 15, rotationLon);
            return (
              <g key={`sign-${i}`}>
                <line
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke="#E6C27A"
                  strokeOpacity="0.3"
                  strokeWidth="0.9"
                />
                <text
                  x={mid.x}
                  y={mid.y}
                  fill={ZODIAC_COLORS[i]}
                  fontSize="15"
                  fontWeight="600"
                  textAnchor="middle"
                  dominantBaseline="central"
                >
                  {ZODIAC_GLYPHS[i]}
                </text>
              </g>
            );
          })}

          {/* Мелкие градусные риски каждые 5° */}
          {Array.from({ length: 72 }, (_, i) => {
            const lon = i * 5;
            const isMajor = lon % 10 === 0;
            const p1 = polarToXY(cx, cy, rSignInner, lon, rotationLon);
            const p2 = polarToXY(cx, cy, rSignInner - (isMajor ? 5 : 2.5), lon, rotationLon);
            return (
              <line
                key={`tick-${i}`}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke="#E6C27A"
                strokeOpacity={isMajor ? '0.45' : '0.2'}
                strokeWidth="0.7"
              />
            );
          })}

          {/* Сетка домов Плацидуса и оси AC / DC / MC / IC (только если указано время) */}
          {wheel.hasExactTime && wheel.houses.length === 12 && (
            <g>
              {wheel.houses.map((cuspLon, idx) => {
                const isAxis = idx === 0 || idx === 3 || idx === 6 || idx === 9;
                const pIn = polarToXY(cx, cy, rAspect, cuspLon, rotationLon);
                const pOut = polarToXY(cx, cy, isAxis ? rOuter + 6 : rSignInner, cuspLon, rotationLon);
                const nextLon = wheel.houses[(idx + 1) % 12];
                const span = normDeg(nextLon - cuspLon);
                const numPos = polarToXY(cx, cy, rHouseNum, normDeg(cuspLon + span / 2), rotationLon);
                return (
                  <g key={`house-${idx}`}>
                    <line
                      x1={pIn.x}
                      y1={pIn.y}
                      x2={pOut.x}
                      y2={pOut.y}
                      stroke={isAxis ? '#E6C27A' : '#9DA3C2'}
                      strokeOpacity={isAxis ? '0.85' : '0.28'}
                      strokeWidth={isAxis ? '1.4' : '0.8'}
                    />
                    <text
                      x={numPos.x}
                      y={numPos.y}
                      fill="#9DA3C2"
                      fillOpacity="0.8"
                      fontSize="9"
                      textAnchor="middle"
                      dominantBaseline="central"
                    >
                      {idx + 1}
                    </text>
                  </g>
                );
              })}

              {/* Подписи осей */}
              {[
                { label: 'AC', lon: wheel.houses[0] },
                { label: 'IC', lon: wheel.houses[3] },
                { label: 'DC', lon: wheel.houses[6] },
                { label: 'MC', lon: wheel.houses[9] },
              ].map((ax) => {
                const pt = polarToXY(cx, cy, rOuter + 14, ax.lon, rotationLon);
                return (
                  <text
                    key={ax.label}
                    x={pt.x}
                    y={pt.y}
                    fill="#E6C27A"
                    fontSize="10"
                    fontWeight="700"
                    textAnchor="middle"
                    dominantBaseline="central"
                  >
                    {ax.label}
                  </text>
                );
              })}
            </g>
          )}

          {/* Линии аспектов в центре */}
          {wheel.aspects.map((asp, idx) => {
            const pA = planetById[asp.from];
            const pB = planetById[asp.to];
            if (!pA || !pB) return null;
            const ptA = polarToXY(cx, cy, rAspect - 2, pA.lon, rotationLon);
            const ptB = polarToXY(cx, cy, rAspect - 2, pB.lon, rotationLon);
            return (
              <line
                key={`asp-${idx}`}
                x1={ptA.x}
                y1={ptA.y}
                x2={ptB.x}
                y2={ptB.y}
                stroke={ASPECT_COLORS[asp.type] || '#9DA3C2'}
                strokeOpacity={asp.type === 'conjunction' ? '0.75' : '0.55'}
                strokeWidth={asp.type === 'square' || asp.type === 'opposition' ? '1.15' : '0.9'}
              />
            );
          })}

          {/* Планеты и их градусы */}
          {placedPlanets.map((p) => {
            const dotPt = polarToXY(cx, cy, rSignInner - 6, p.lon, rotationLon);
            const glyphPt = polarToXY(cx, cy, rPlanet, p.displayLon, rotationLon);
            const degPt = polarToXY(cx, cy, rPlanet - 15, p.displayLon, rotationLon);
            return (
              <g key={p.id}>
                <circle cx={dotPt.x} cy={dotPt.y} r="2.2" fill="#E6C27A" />
                <line
                  x1={dotPt.x}
                  y1={dotPt.y}
                  x2={glyphPt.x}
                  y2={glyphPt.y}
                  stroke="#E6C27A"
                  strokeOpacity="0.25"
                  strokeWidth="0.6"
                />
                <text
                  x={glyphPt.x}
                  y={glyphPt.y}
                  fill="#F7F5F0"
                  fontSize="13.5"
                  fontWeight="600"
                  textAnchor="middle"
                  dominantBaseline="central"
                >
                  {p.symbol}
                </text>
                <text
                  x={degPt.x}
                  y={degPt.y}
                  fill={p.retrograde ? '#D98A9C' : '#9DA3C2'}
                  fontSize="7.5"
                  textAnchor="middle"
                  dominantBaseline="central"
                >
                  {p.degreeInSign}°{p.retrograde ? 'R' : ''}
                </text>
              </g>
            );
          })}
        </svg>

        <div className="w-full flex items-center justify-between px-2 pt-1.5 text-[10px] text-[#9DA3C2]">
          <span>
            {wheel.hasExactTime
              ? 'Дома: Плацидус · Оси AC / MC'
              : 'Космограмма (без времени дома не строятся)'}
          </span>
          <button
            type="button"
            disabled={downloading}
            onClick={handleDownloadPng}
            className="px-2.5 py-1 rounded-full bg-[#E6C27A]/15 border border-[#E6C27A]/35 text-[#E6C27A] hover:border-[#E6C27A] transition-colors"
          >
            {downloading ? 'Сохраняю...' : 'Скачать PNG'}
          </button>
        </div>
      </div>
    </div>
  );
}