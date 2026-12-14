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
  highlight?: boolean;
  title: string;
  priceByn: string;
  priceRub: string;
  priceStarsLabel: string;
  tributeUrl: string;
  desc: string;
}> = [
  {
    key: 'sos',
    title: '✨ Искра · 5 разборов',
    priceByn: '4.99 BYN',
    priceRub: '~149 ₽',
    priceStarsLabel: '75 ⭐',
    tributeUrl: 'https://web.tribute.tg/p/NVl',
    desc: 'Пакет не сгорает — натальная карта, совместимость, Таро или скриншот',
  },
  {
    key: 'week',
    title: '🌌 Сумерки · 7 дней',
    priceByn: '7.99 BYN',
    priceRub: '~239 ₽',
    priceStarsLabel: '120 ⭐',
    tributeUrl: 'https://web.tribute.tg/p/NVm',
    desc: 'Безлимитные разборы, совместимость, Таро и Подружка 24/7 на неделю',
  },
  {
    key: 'month',
    badge: 'Хит',
    highlight: true,
    title: '🌕 Полнолуние · 1 месяц',
    priceByn: '14.99 BYN',
    priceRub: '~449 ₽',
    priceStarsLabel: '220 ⭐',
    tributeUrl: 'https://web.tribute.tg/p/NVn',
    desc: 'Полный доступ ко всем раскладам, совместимости и Подружке 24/7',
  },
  {
    key: 'year',
    badge: 'Выгода ~50%',
    title: '🌑 Затмение · 1 год',
    priceByn: '89.99 BYN',
    priceRub: '~2 690 ₽',
    priceStarsLabel: '1 350 ⭐',
    tributeUrl: 'https://web.tribute.tg/p/NVo',
    desc: 'Максимум поддержки на весь год (~7.50 BYN / мес)',
  },
];

export default function PricingModal({
  open,
  onClose,
  user,
  onPurchased,
}: PricingModalProps) {
  const [buyingKey, setBuyingKey] = useState<PlanOfferKey | null>(null);
  const [waitingCardSync, setWaitingCardSync] = useState(false);
  const [selectedCardOffer, setSelectedCardOffer] = useState<(typeof OFFERS)[number] | null>(null);
  const [cardGuideAccepted, setCardGuideAccepted] = useState(false);
  const [error, setError] = useState('');

  React.useEffect(() => {
    if (!open) {
      setSelectedCardOffer(null);
      setCardGuideAccepted(false);
      return;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  React.useEffect(() => {
    if (!open || !waitingCardSync) return;
    const syncProfile = async () => {
      try {
        const res = await fetch(`/api/payments/stars?userId=${encodeURIComponent(user.id)}`);
        const data = await res.json();
        if (res.ok && data.user) {
          onPurchased(data.user);
        }
      } catch {
        // ignore
      }
    };
    const onFocus = () => {
      void syncProfile();
    };
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        void syncProfile();
      }
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [open, waitingCardSync, user.id, onPurchased]);

  if (!open) return null;

  const handleOpenCardGuide = (offer: (typeof OFFERS)[number]) => {
    setError('');
    setSelectedCardOffer(offer);
    setCardGuideAccepted(false);
  };

  const handleProceedCardPayment = () => {
    if (!selectedCardOffer || !cardGuideAccepted) return;
    setError('');
    setWaitingCardSync(true);
    const tributeUrl = selectedCardOffer.tributeUrl;

    const tg = (
      window as unknown as {
        Telegram?: {
          WebApp?: {
            openLink?: (url: string) => void;
          };
        };
      }
    ).Telegram?.WebApp;

    if (tg?.openLink) {
      tg.openLink(tributeUrl);
    } else {
      window.open(tributeUrl, '_blank');
    }
  };

  const handleBuyStars = async (offerKey: PlanOfferKey) => {
    setBuyingKey(offerKey);
    setError('');
    try {
      const tg = (
        window as unknown as {
          Telegram?: {
            WebApp?: {
              openInvoice?: (url: string, cb?: (status: string) => void) => void;
            };
          };
        }
      ).Telegram?.WebApp;

      if (!tg?.openInvoice) {
        throw new Error('Открой LUNÉA внутри Telegram, чтобы оплатить через Stars');
      }

      const res = await fetch('/api/payments/stars', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          telegramId: user.telegram_id,
          offerKey,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.invoiceUrl) {
        throw new Error(data.error || 'Не удалось создать счёт');
      }

      tg.openInvoice(data.invoiceUrl, async (status: string) => {
        if (status === 'paid') {
          for (let attempt = 0; attempt < 3; attempt++) {
            await new Promise((r) => setTimeout(r, 900));
            try {
              const syncRes = await fetch(
                `/api/payments/stars?userId=${encodeURIComponent(user.id)}`
              );
              const syncData = await syncRes.json();
              if (syncRes.ok && syncData.user) {
                onPurchased(syncData.user);
                break;
              }
            } catch {
              // ignore and retry
            }
          }
          setBuyingKey(null);
          onClose();
        } else if (status === 'failed') {
          setError('Оплата не прошла. Попробуй ещё раз.');
          setBuyingKey(null);
        } else {
          setBuyingKey(null);
        }
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Ошибка оплаты');
      setBuyingKey(null);
    }
  };

  const hasActiveSub =
    Boolean(user.is_admin) ||
    (['week', 'month', 'year'].includes(String(user.plan_code || '')) &&
      Boolean(user.subscription_expires_at) &&
      new Date(user.subscription_expires_at!).getTime() > Date.now());
  const isOutOfReadings =
    !hasActiveSub &&
    Number(user.free_deep_readings_left || 0) + Number(user.paid_deep_readings_left || 0) <= 0;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl bg-[#141833] border border-[#E6C27A]/40 p-5 space-y-4 max-h-[90vh] overflow-y-auto overscroll-contain">
        {selectedCardOffer ? (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[10px] uppercase tracking-[0.25em] text-[#E6C27A]">
                  ОПЛАТА КАРТОЙ · ИНСТРУКЦИЯ
                </span>
                <h2 className="text-lg font-semibold text-[#F7F5F0] mt-0.5">
                  {selectedCardOffer.title}
                </h2>
                <p className="text-xs text-[#9DA3C2] mt-0.5">
                  Ориентировочно {selectedCardOffer.priceByn} ({selectedCardOffer.priceRub})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCardOffer(null)}
                className="text-xs px-2.5 py-1 rounded-lg bg-white/10 text-[#9DA3C2]"
              >
                Назад
              </button>
            </div>

            <div className="rounded-2xl border border-[#E6C27A]/35 bg-[#0B0D1E]/85 p-4 space-y-2.5">
              <p className="text-xs font-semibold text-[#E6C27A]">
                ❗ Важно перед оплатой:
              </p>
              <ol className="text-xs text-[#F7F5F0]/90 leading-relaxed list-decimal list-inside space-y-1.5">
                <li>После нажатия откроется страница платёжного сервиса Tribute.</li>
                <li>
                  Авторизуйся{' '}
                  <span className="text-[#E6C27A] font-semibold">именно через Telegram</span>{' '}
                  (не через почту!), чтобы доступ открылся автоматически.
                </li>
                <li>Выбери страну своей карты и введи реквизиты.</li>
              </ol>

              <div className="rounded-xl bg-[#E6C27A]/10 border border-[#E6C27A]/30 p-2.5 text-[11px] text-[#E6C27A] leading-snug">
                ⚠️ Оплата списывается в ₽ — из-за конвертации банка итоговая сумма в BYN может быть чуть выше указанной (например, ~5.50–5.80 BYN вместо 4.99 BYN).
              </div>
            </div>

            <label className="flex items-start gap-2.5 cursor-pointer select-none rounded-xl bg-white/[0.03] border border-white/10 p-3">
              <input
                type="checkbox"
                checked={cardGuideAccepted}
                onChange={(e) => setCardGuideAccepted(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded accent-[#E6C27A] shrink-0"
              />
              <span className="text-xs text-[#F7F5F0]/90 leading-snug">
                Я ознакомилась с инструкцией, авторизуюсь через Telegram и понимаю про конвертацию банка
              </span>
            </label>

            <button
              type="button"
              disabled={!cardGuideAccepted}
              onClick={handleProceedCardPayment}
              className="w-full py-3 rounded-xl lunea-gold-btn text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition"
            >
              Перейти к оплате картой
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[10px] uppercase tracking-[0.25em] text-[#E6C27A]">
                  {isOutOfReadings ? 'РАЗБОРЫ ЗАКОНЧИЛИСЬ' : 'LUNÉA · ТАРИФЫ'}
                </span>
                <h2 className="text-lg font-semibold text-[#F7F5F0] mt-0.5">
                  {isOutOfReadings
                    ? 'Открой доступ или забери +2 за подругу'
                    : 'Бережная ясность без лишних пауз'}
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
                  className={`rounded-2xl p-3.5 bg-[#0B0D1E]/85 border flex items-center justify-between gap-3 ${
                    offer.highlight
                      ? 'border-[#E6C27A]/65 shadow-[0_0_20px_rgba(230,194,122,0.12)]'
                      : 'border-[#E6C27A]/20'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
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
                    <p className="text-[10px] text-[#9DA3C2]/75">
                      Картой {offer.priceRub} · или {offer.priceStarsLabel}
                    </p>
                  </div>

                  <div className="flex flex-col gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={buyingKey !== null}
                      onClick={() => handleOpenCardGuide(offer)}
                      className="px-3.5 py-2 rounded-xl lunea-gold-btn text-xs font-semibold whitespace-nowrap disabled:opacity-50"
                    >
                      {offer.priceByn}
                    </button>
                    <button
                      type="button"
                      disabled={buyingKey !== null}
                      onClick={() => handleBuyStars(offer.key)}
                      className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-[11px] font-medium text-[#F7F5F0] whitespace-nowrap disabled:opacity-50 transition"
                    >
                      {buyingKey === offer.key ? '...' : offer.priceStarsLabel}
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-2xl border border-[#E6C27A]/25 bg-white/[0.03] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#F7F5F0]">
                  🎁 Или получи +2 разбора бесплатно
                </p>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 font-medium">
                  Без оплаты
                </span>
              </div>
              <p className="text-[11px] text-[#9DA3C2] leading-relaxed">
                Отправь ссылку подруге — как только она зайдёт в LUNÉA, вы обе получите по +2 глубоких разбора.
              </p>
              <button
                type="button"
                onClick={() => {
                  const refLink = `https://t.me/BatLuneabot?startapp=${user.referral_code || `ref_${user.telegram_id}`}`;
                  const text =
                    'Лови приглашение в LUNÉA 🌙 Разборы переписок, Таро и натальная карта — нам обеим дадут по +2 бесплатных разбора ✨';
                  const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(refLink)}&text=${encodeURIComponent(text)}`;
                  const tg = (window as unknown as {
                    Telegram?: { WebApp?: { openTelegramLink?: (url: string) => void } };
                  }).Telegram?.WebApp;
                  if (tg?.openTelegramLink) {
                    tg.openTelegramLink(shareUrl);
                  } else {
                    window.open(shareUrl, '_blank');
                  }
                }}
                className="w-full py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-[#F7F5F0] transition"
              >
                💌 Поделиться с подругой (+2 разбора)
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}