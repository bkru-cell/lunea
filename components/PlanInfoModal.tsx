'use client';

import React from 'react';
import { UserProfile } from '@/types/lunea';

interface PlanInfoModalProps {
  open: boolean;
  onClose: () => void;
  user: UserProfile;
  totalReadings: number;
  onOpenPricing: () => void;
}

type PlanDetails = {
  title: string;
  badge: string;
  subtitle: string;
  features: string[];
};

const PLAN_DETAILS: Record<string, PlanDetails> = {
  free: {
    title: 'Бесплатный старт',
    badge: 'FREE',
    subtitle: 'Знакомство с LUNÉA и ежедневная поддержка',
    features: [
      '5 бесплатных глубоких разборов на старте',
      'Карта дня и астрологический фон каждый день',
      'Натальная карта, совместимость и расклады Таро за разборы',
      '+2 разбора тебе и подруге за приглашение по ссылке',
    ],
  },
  sos: {
    title: 'Пакет разборов',
    badge: 'ПАКЕТ',
    subtitle: 'Оплаченные разборы не сгорают по времени',
    features: [
      'Все доступные разборы сохраняются на балансе бессрочно',
      'Подходит для натальной карты, совместимости, Таро и скриншотов',
      'Карта дня и астрофон доступны каждый день бесплатно',
      '+2 разбора за каждого приглашённого друга',
    ],
  },
  week: {
    title: 'Подписка на 7 дней',
    badge: '7 ДНЕЙ',
    subtitle: 'Полный доступ ко всем инструментам на неделю',
    features: [
      'Безлимитные расклады Таро и разборы скриншотов переписок',
      'Безлимитные натальные карты и проверки совместимости',
      'ИИ-Компаньон 24/7 без пауз и ограничений по диалогу',
      'Карта дня и персональный астрологический фон',
    ],
  },
  month: {
    title: 'Подписка на 1 месяц',
    badge: '1 МЕСЯЦ',
    subtitle: 'Максимум ясности и поддержки каждый день',
    features: [
      'Безлимитные разборы скриншотов, Таро, совместимости и натальных карт',
      'ИИ-Компаньон 24/7 с памятью о твоих ситуациях',
      'Приоритетная глубина разборов и персональные советы',
      'Карта дня и ежедневный астрологический фон',
    ],
  },
  year: {
    title: 'Подписка на 1 год',
    badge: '1 ГОД',
    subtitle: 'Полный доступ на 365 дней с максимальной выгодой',
    features: [
      'Безлимитные разборы скриншотов, Таро, совместимости и натальных карт',
      'ИИ-Компаньон 24/7 с долгосрочной памятью на весь год',
      'Все будущие обновления и новые расклады LUNÉA',
      'Выгода ~50% по сравнению с помесячной оплатой',
    ],
  },
};

export default function PlanInfoModal({
  open,
  onClose,
  user,
  totalReadings,
  onOpenPricing,
}: PlanInfoModalProps) {
  React.useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  if (!open) return null;

  const code = String(user.plan_code || 'free').toLowerCase();
  const info = PLAN_DETAILS[code] || PLAN_DETAILS.free;
  const isUnlimited = ['week', 'month', 'year'].includes(code);

  const formattedExpiry = user.subscription_expires_at
    ? new Date(user.subscription_expires_at).toLocaleDateString('ru-RU', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl bg-[#141833] border border-[#E6C27A]/40 p-5 space-y-4 max-h-[85vh] overflow-y-auto overscroll-contain"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="text-[10px] uppercase tracking-[0.25em] text-[#E6C27A]">
              ТВОЙ ТАРИФ · {info.badge}
            </span>
            <h2 className="text-lg font-semibold text-[#F7F5F0] mt-0.5">
              {info.title}
            </h2>
            <p className="text-xs text-[#9DA3C2] mt-0.5">{info.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-xs px-2.5 py-1 rounded-lg bg-white/10 text-[#9DA3C2]"
          >
            Закрыть
          </button>
        </div>

        <div className="rounded-2xl bg-[#0B0D1E]/85 border border-white/10 p-3.5 flex items-center justify-between">
          <span className="text-xs text-[#9DA3C2]">
            {isUnlimited ? 'Статус доступа' : 'Осталось разборов'}
          </span>
          <span className="text-sm font-semibold text-[#E6C27A]">
            {isUnlimited
              ? formattedExpiry
                ? `До ${formattedExpiry}`
                : 'Активен'
              : `${totalReadings}`}
          </span>
        </div>

        <div className="space-y-2">
          <p className="text-[11px] uppercase tracking-wider text-[#9DA3C2]">
            Что входит в тариф
          </p>
          <ul className="space-y-2">
            {info.features.map((item, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2.5 text-xs text-[#F7F5F0]/90 leading-relaxed"
              >
                <span className="text-[#E6C27A] mt-0.5 shrink-0">✦</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenPricing();
          }}
          className="w-full py-3 rounded-full lunea-gold-btn text-xs font-semibold"
        >
          {isUnlimited ? 'Продлить или сменить тариф ✨' : 'Улучшить тариф ✨'}
        </button>
      </div>
    </div>
  );
}