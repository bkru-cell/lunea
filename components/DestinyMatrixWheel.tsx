'use client';

import React, { useRef, useState } from 'react';
import { ARCANA_NAMES, CalculatedMatrix } from '@/lib/matrix';

interface DestinyMatrixWheelProps {
  matrix: CalculatedMatrix;
  personName: string;
}

export default function DestinyMatrixWheel({
  matrix: m,
  personName,
}: DestinyMatrixWheelProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [downloading, setDownloading] = useState(false);

  const size = 400;
  const cx = 200;
  const cy = 200;
  const R = 152;
  const dR = R * 0.7071;

  // 8 вершин восьмиугольника
  const ptA = { x: cx - R, y: cy };       // Лево (день)
  const ptB = { x: cx, y: cy - R };       // Верх (месяц)
  const ptC = { x: cx + R, y: cy };       // Право (год)
  const ptD = { x: cx, y: cy + R };       // Низ (хвост)
  const ptF = { x: cx - dR, y: cy - dR }; // Верх-лево (мужской род)
  const ptG = { x: cx + dR, y: cy - dR }; // Верх-право (женский род)
  const ptH = { x: cx + dR, y: cy + dR }; // Низ-право (мужской род)
  const ptI = { x: cx - dR, y: cy + dR }; // Низ-лево (женский род)

  // Внутренние точки осей
  const ptA1 = { x: cx - R * 0.74, y: cy };
  const ptA2 = { x: cx - R * 0.52, y: cy };
  const ptB1 = { x: cx, y: cy - R * 0.74 };
  const ptB2 = { x: cx, y: cy - R * 0.52 };
  const ptC1 = { x: cx + R * 0.74, y: cy };
  const ptC2 = { x: cx + R * 0.52, y: cy };
  const ptD1 = { x: cx, y: cy + R * 0.74 };
  const ptD2 = { x: cx, y: cy + R * 0.52 };

  // Линия любви и денег (между ptD2 и ptC2)
  const ptBal = { x: (ptD2.x + ptC2.x) / 2, y: (ptD2.y + ptC2.y) / 2 };
  const ptLove = { x: (ptD2.x + ptBal.x) / 2, y: (ptD2.y + ptBal.y) / 2 };
  const ptMoney = { x: (ptC2.x + ptBal.x) / 2, y: (ptC2.y + ptBal.y) / 2 };

  const handleDownloadPng = () => {
    const svgEl = svgRef.current;
    if (!svgEl || downloading) return;
    setDownloading(true);
    try {
      const svgStr = new XMLSerializer().serializeToString(svgEl);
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
          const a = document.createElement('a');
          a.href = canvas.toDataURL('image/png');
          a.download = `lunea-matrix-${personName.toLowerCase().replace(/\s+/g, '-')}.png`;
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

  const renderNode = (
    x: number,
    y: number,
    val: number,
    r: number,
    fill: string,
    stroke = '#E6C27A',
    textColor = '#FFFFFF'
  ) => (
    <g>
      <circle cx={x} cy={y} r={r} fill={fill} stroke={stroke} strokeWidth="1.5" />
      <text
        x={x}
        y={y}
        fill={textColor}
        fontSize={r >= 17 ? '13' : r >= 13 ? '10.5' : '9'}
        fontWeight="700"
        textAnchor="middle"
        dominantBaseline="central"
      >
        {val}
      </text>
    </g>
  );

  return (
    <div className="space-y-3">
      <div className="rounded-2xl bg-[#0B0D1E]/95 border border-[#E6C27A]/25 p-2 flex flex-col items-center">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${size} ${size}`}
          className="w-full max-w-[340px] h-auto"
          xmlns="http://www.w3.org/2000/svg"
        >
          <rect width={size} height={size} rx="20" fill="#0B0D1E" />

          {/* Внутренний круг */}
          <circle cx={cx} cy={cy} r={R * 0.52} fill="none" stroke="#E6C27A" strokeOpacity="0.2" strokeWidth="1" />

          {/* Восьмиугольник */}
          <polygon
            points={`${ptA.x},${ptA.y} ${ptF.x},${ptF.y} ${ptB.x},${ptB.y} ${ptG.x},${ptG.y} ${ptC.x},${ptC.y} ${ptH.x},${ptH.y} ${ptD.x},${ptD.y} ${ptI.x},${ptI.y}`}
            fill="#111530"
            fillOpacity="0.55"
            stroke="#E6C27A"
            strokeOpacity="0.35"
            strokeWidth="1"
          />

          {/* Личный квадрат (ромб) */}
          <polygon
            points={`${ptA.x},${ptA.y} ${ptB.x},${ptB.y} ${ptC.x},${ptC.y} ${ptD.x},${ptD.y}`}
            fill="none"
            stroke="#E6C27A"
            strokeOpacity="0.55"
            strokeWidth="1.2"
          />

          {/* Родовой квадрат */}
          <polygon
            points={`${ptF.x},${ptF.y} ${ptG.x},${ptG.y} ${ptH.x},${ptH.y} ${ptI.x},${ptI.y}`}
            fill="none"
            stroke="#9DA3C2"
            strokeOpacity="0.4"
            strokeWidth="1.1"
          />

          {/* Оси */}
          <line x1={ptA.x} y1={ptA.y} x2={ptC.x} y2={ptC.y} stroke="#E6C27A" strokeOpacity="0.3" strokeWidth="1" />
          <line x1={ptB.x} y1={ptB.y} x2={ptD.x} y2={ptD.y} stroke="#E6C27A" strokeOpacity="0.3" strokeWidth="1" />
          <line x1={ptF.x} y1={ptF.y} x2={ptH.x} y2={ptH.y} stroke="#60A5FA" strokeOpacity="0.35" strokeWidth="1" />
          <line x1={ptG.x} y1={ptG.y} x2={ptI.x} y2={ptI.y} stroke="#F472B6" strokeOpacity="0.35" strokeWidth="1" />

          {/* Линия любви и денег */}
          <line
            x1={ptD2.x}
            y1={ptD2.y}
            x2={ptC2.x}
            y2={ptC2.y}
            stroke="#E6C27A"
            strokeOpacity="0.55"
            strokeDasharray="3 3"
            strokeWidth="1.2"
          />

          {/* Иконки сердца и $ */}
          <text x={ptLove.x - 14} y={ptLove.y - 10} fontSize="11" textAnchor="middle">❤️</text>
          <text x={ptMoney.x - 10} y={ptMoney.y - 14} fill="#62C38E" fontSize="12" fontWeight="700" textAnchor="middle">$</text>

          {/* Углы родового квадрата */}
          {renderNode(ptF.x, ptF.y, m.f, 14, '#181D3D', '#9DA3C2')}
          {renderNode(ptG.x, ptG.y, m.g, 14, '#181D3D', '#9DA3C2')}
          {renderNode(ptH.x, ptH.y, m.h, 14, '#181D3D', '#9DA3C2')}
          {renderNode(ptI.x, ptI.y, m.i, 14, '#181D3D', '#9DA3C2')}

          {/* Внутренние точки */}
          {renderNode(ptA1.x, ptA1.y, m.a1, 11, '#2563EB', '#93C5FD')}
          {renderNode(ptA2.x, ptA2.y, m.a2, 11, '#0891B2', '#67E8F9')}
          {renderNode(ptB1.x, ptB1.y, m.b1, 11, '#2563EB', '#93C5FD')}
          {renderNode(ptB2.x, ptB2.y, m.b2, 11, '#0891B2', '#67E8F9')}
          {renderNode(ptC1.x, ptC1.y, m.c1, 11, '#181D3D', '#9DA3C2')}
          {renderNode(ptC2.x, ptC2.y, m.c2, 11, '#EA580C', '#FDBA74')}
          {renderNode(ptD1.x, ptD1.y, m.d1, 11, '#181D3D', '#9DA3C2')}
          {renderNode(ptD2.x, ptD2.y, m.d2, 11, '#EA580C', '#FDBA74')}

          {/* Любовь / Баланс / Деньги */}
          {renderNode(ptLove.x, ptLove.y, m.love, 10.5, '#181D3D', '#F472B6')}
          {renderNode(ptBal.x, ptBal.y, m.balance, 10.5, '#181D3D', '#E6C27A')}
          {renderNode(ptMoney.x, ptMoney.y, m.money, 10.5, '#181D3D', '#62C38E')}

          {/* 4 главные вершины и центр */}
          {renderNode(ptA.x, ptA.y, m.a, 18, '#7C3AED', '#DDD6FE')}
          {renderNode(ptB.x, ptB.y, m.b, 18, '#7C3AED', '#DDD6FE')}
          {renderNode(ptC.x, ptC.y, m.c, 18, '#DC2626', '#FCA5A5')}
          {renderNode(ptD.x, ptD.y, m.d, 18, '#DC2626', '#FCA5A5')}
          {renderNode(cx, cy, m.e, 19, '#E6C27A', '#FFFBEB', '#0B0D1E')}
        </svg>

        <div className="w-full flex items-center justify-between px-2 pt-1.5 text-[10px] text-[#9DA3C2]">
          <span>Возраст: {m.age} · Классический расчёт</span>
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

      {/* Компактная легенда: что значат главные цифры */}
      <div className="grid grid-cols-2 gap-2 text-[11px]">
        <div className="rounded-xl bg-[#0B0D1E]/75 border border-white/10 p-2.5">
          <p className="text-[#9DA3C2] text-[10px]">🟣 Слева · Главный талант</p>
          <p className="text-[#F7F5F0] font-semibold mt-0.5">
            {m.a} — {ARCANA_NAMES[m.a]}
          </p>
        </div>
        <div className="rounded-xl bg-[#0B0D1E]/75 border border-white/10 p-2.5">
          <p className="text-[#9DA3C2] text-[10px]">🟡 Центр · Зона комфорта</p>
          <p className="text-[#E6C27A] font-semibold mt-0.5">
            {m.e} — {ARCANA_NAMES[m.e]}
          </p>
        </div>
        <div className="rounded-xl bg-[#0B0D1E]/75 border border-white/10 p-2.5">
          <p className="text-[#9DA3C2] text-[10px]">❤️ Отношения · 💵 Деньги</p>
          <p className="text-[#F7F5F0] font-semibold mt-0.5">
            {m.love} · {m.balance} · {m.money}
          </p>
        </div>
        <div className="rounded-xl bg-[#0B0D1E]/75 border border-white/10 p-2.5">
          <p className="text-[#9DA3C2] text-[10px]">🔴 Низ · Кармический хвост</p>
          <p className="text-[#D98A9C] font-semibold mt-0.5">
            {m.karmicTail.join(' – ')}
          </p>
        </div>
      </div>
    </div>
  );
}