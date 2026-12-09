import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';
import { UserProfile } from '@/types/lunea';

export type PlanOfferKey = 'sos' | 'week' | 'month' | 'year';

const OFFERS: Record<
  PlanOfferKey,
  {
    title: string;
    priceRub: number;
    planCode: 'sos' | 'week' | 'month' | 'year';
    days: number;
    sosCredits: number;
  }
> = {
  sos: {
    title: 'SOS-разбор',
    priceRub: 149,
    planCode: 'sos',
    days: 0,
    sosCredits: 1,
  },
  week: {
    title: 'Подписка на 7 дней',
    priceRub: 349,
    planCode: 'week',
    days: 7,
    sosCredits: 0,
  },
  month: {
    title: 'Подписка на 1 месяц',
    priceRub: 790,
    planCode: 'month',
    days: 30,
    sosCredits: 0,
  },
  year: {
    title: 'Подписка на год',
    priceRub: 4990,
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
      free_deep_readings_left: 0,
      paid_deep_readings_left: 0,
      companion_messages_used: 0,
    };

    const expiresAt =
      offer.days > 0
        ? new Date(Date.now() + offer.days * 24 * 60 * 60 * 1000).toISOString()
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
          currency: 'RUB',
          status: 'paid',
          provider: 'test_instant',
          metadata: { title: offer.title },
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
