'use client';

import React, { useState } from 'react';
import { PlanOfferKey } from '@/app/api/orders/route';
import { UserProfile } from '@/types/lunea';

interface PricingModalProps {
  open: boolean;
  onClose: () => void;
  user: UserProfile;
  onPurchased: (updatedUser: UserProfile) => void;
}

const OFFERS: Array<{
  key: PlanOfferKey;
  badge?: string;
  title: string;
  price: string;
  desc: string;
}> = [
  {
    key: 'sos',
    title: 'SOS-разбор',
    price: '149 ₽',
    desc: '+1 глубокий разбор переписки и ситуации прямо сейчас',
  },
  {
    key: 'week',
    title: 'Подписка на 7 дней',
    price: '349 ₽',
    desc: 'Безлимитные разборы скриншотов, Таро и Компаньон на неделю',
  },
  {
    key: 'month',
    badge: 'Популярный',
    title: 'Подписка на 1 месяц',
    price: '790 ₽',
    desc: 'Полный доступ ко всем раскладам, совместимости и Компаньону 24/7',
  },
  {
    key: 'year',
    badge: 'Выгодно',
    title: 'Подписка на год',
    price: '4 990 ₽',
    desc: 'Максимум поддержки и выгоды на весь год с LUNÉA',
  },
];

export default function PricingModal({
  open,
  onClose,
  user,
  onPurchased,
}: PricingModalProps) {
  const [buyingKey, setBuyingKey] = useState<PlanOfferKey | null>(null);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleBuy = async (offerKey: PlanOfferKey) => {
    setBuyingKey(offerKey);
    setError('');
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          user,
          offerKey,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Не удалось оформить тариф');
      if (data.user) onPurchased(data.user);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Ошибка оплаты');
    } finally {
      setBuyingKey(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl bg-[#141833] border border-[#E6C27A]/40 p-5 space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="text-[10px] uppercase tracking-[0.25em] text-[#E6C27A]">
              LUNÉA · ТАРИФЫ
            </span>
            <h2 className="text-lg font-semibold text-[#F7F5F0] mt-0.5">
              Бережная ясность без лишних пауз
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-xs px-2.5 py-1 rounded-lg bg-white/10 text-[#9DA3C2]"
          >
            Закрыть
          </button>
        </div>

        {error && (
          <div className="rounded-xl p-2.5 text-xs text-[#D98A9C] bg-[#D98A9C]/10 border border-[#D98A9C]/30">
            {error}
          </div>
        )}

        <div className="space-y-2.5">
          {OFFERS.map((offer) => (
            <div
              key={offer.key}
              className="rounded-2xl p-3.5 bg-[#0B0D1E]/85 border border-[#E6C27A]/20 flex items-center justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-[#F7F5F0]">
                    {offer.title}
                  </span>
                  {offer.badge && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#E6C27A]/20 text-[#E6C27A]">
                      {offer.badge}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#9DA3C2] leading-snug">
                  {offer.desc}
                </p>
              </div>

              <button
                type="button"
                disabled={buyingKey !== null}
                onClick={() => handleBuy(offer.key)}
                className="px-3.5 py-2.5 rounded-xl lunea-gold-btn text-xs whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                {buyingKey === offer.key ? '...' : offer.price}
              </button>
            </div>
          ))}
        </div>

        <p className="text-[11px] text-[#9DA3C2] text-center">
          Тестовая активация включена для проверки флоу; при деплое подключается
          платёжный провайдер.
        </p>
      </div>
    </div>
  );
}
