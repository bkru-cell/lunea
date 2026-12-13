import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';
import { UserProfile } from '@/types/lunea';

export type PlanOfferKey = 'sos' | 'week' | 'month' | 'year';

export const OFFERS: Record<
  PlanOfferKey,
  {
    title: string;
    priceByn: number;
    priceRub: number;
    priceStars: number;
    planCode: 'sos' | 'week' | 'month' | 'year';
    days: number;
    sosCredits: number;
  }
> = {
  sos: {
    title: '✨ Искра · 5 разборов',
    priceByn: 4.99,
    priceRub: 149,
    priceStars: 75,
    planCode: 'sos',
    days: 0,
    sosCredits: 5,
  },
  week: {
    title: '🌌 Сумерки · 7 дней',
    priceByn: 7.99,
    priceRub: 239,
    priceStars: 120,
    planCode: 'week',
    days: 7,
    sosCredits: 0,
  },
  month: {
    title: '🌕 Полнолуние · 1 месяц',
    priceByn: 14.99,
    priceRub: 449,
    priceStars: 220,
    planCode: 'month',
    days: 30,
    sosCredits: 0,
  },
  year: {
    title: '🌑 Затмение · 1 год',
    priceByn: 89.99,
    priceRub: 2690,
    priceStars: 1350,
    planCode: 'year',
    days: 365,
    sosCredits: 0,
  },
};

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { userId, user, offerKey } = body || {};

    const offer = OFFERS[offerKey as PlanOfferKey];
    if (!offer) {
      return NextResponse.json({ error: 'Неизвестный тариф' }, { status: 400 });
    }

    const baseUser: UserProfile = user || {
      id: userId || 'preview',
      telegram_id: 999000111,
      display_name: 'Алина',
      plan_code: 'free',
      free_deep_readings_left: 5,
      paid_deep_readings_left: 0,
      companion_messages_used: 0,
    };

    const currentExpiryMs = baseUser.subscription_expires_at
      ? new Date(baseUser.subscription_expires_at).getTime()
      : 0;
    const baseMs = Math.max(Date.now(), Number.isFinite(currentExpiryMs) ? currentExpiryMs : 0);

    const expiresAt =
      offer.days > 0
        ? new Date(baseMs + offer.days * 24 * 60 * 60 * 1000).toISOString()
        : baseUser.subscription_expires_at || null;

    const updatedUser: UserProfile = {
      ...baseUser,
      plan_code:
        offer.days > 0
          ? offer.planCode
          : baseUser.plan_code === 'free'
          ? 'sos'
          : baseUser.plan_code,
      subscription_expires_at: expiresAt,
      paid_deep_readings_left:
        (baseUser.paid_deep_readings_left || 0) + offer.sosCredits,
    };

    try {
      if (userId) {
        const supabase = getSupabaseAdminClient();

        await supabase.from('orders').insert({
          user_id: userId,
          plan_code: offer.planCode,
          amount_rub: offer.priceRub,
          currency: 'BYN',
          status: 'paid',
          provider: 'test_instant',
          metadata: {
            title: offer.title,
            amount_byn: offer.priceByn,
            amount_rub: offer.priceRub,
            stars: offer.priceStars,
          },
        });

        await supabase
          .from('users')
          .update({
            plan_code: updatedUser.plan_code,
            subscription_expires_at: updatedUser.subscription_expires_at,
            paid_deep_readings_left: updatedUser.paid_deep_readings_left,
          })
          .eq('id', userId);
      }
    } catch {
      // В режиме предпросмотра без сети обновляем состояние на клиенте
    }

    return NextResponse.json({
      ok: true,
      offer,
      user: updatedUser,
    });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Order error' },
      { status: 500 }
    );
  }
}