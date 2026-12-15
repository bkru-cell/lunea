import { getSupabaseAdminClient } from '@/lib/supabase';

const SUBSCRIBER_DAILY_ANTISPAM_LIMIT = 15;

export type LimitCheckResult =
  | {
      allowed: true;
      isSubscriber: boolean;
      freeLeft: number;
      paidLeft: number;
      dailyUsed: number;
    }
  | {
      allowed: false;
      status: number;
      code: 'NO_CREDITS' | 'ANTISPAM_LIMIT';
      error: string;
    };

export async function consumeReadingOrCheckLimit(
  userId?: string | null
): Promise<LimitCheckResult> {
  if (!userId || userId === 'preview' || userId === '00000000-0000-0000-0000-000000000001') {
    return {
      allowed: true,
      isSubscriber: false,
      freeLeft: 5,
      paidLeft: 0,
      dailyUsed: 0,
    };
  }

  try {
    const supabase = getSupabaseAdminClient();
    const { data: user, error } = await supabase
      .from('users')
      .select(
        'id, is_admin, plan_code, subscription_expires_at, free_deep_readings_left, paid_deep_readings_left, daily_requests_used, daily_requests_reset_at'
      )
      .eq('id', userId)
      .maybeSingle();

    if (error || !user) {
      return {
        allowed: true,
        isSubscriber: false,
        freeLeft: 5,
        paidLeft: 0,
        dailyUsed: 0,
      };
    }

    const todayKey = new Date().toISOString().slice(0, 10);
    const dailyUsed =
      user.daily_requests_reset_at === todayKey
        ? Number(user.daily_requests_used || 0)
        : 0;

    // Админов не ограничиваем и разборы с них не списываем
    if (user.is_admin) {
      return {
        allowed: true,
        isSubscriber: true,
        freeLeft: Number(user.free_deep_readings_left || 0),
        paidLeft: Number(user.paid_deep_readings_left || 0),
        dailyUsed,
      };
    }

    const hasActiveSub =
      ['week', 'month', 'year'].includes(String(user.plan_code || '')) &&
      Boolean(user.subscription_expires_at) &&
      new Date(user.subscription_expires_at).getTime() > Date.now();

    // Скрытый антиспам-лимит для подписчиков
    if (hasActiveSub) {
      if (dailyUsed >= SUBSCRIBER_DAILY_ANTISPAM_LIMIT) {
        return {
          allowed: false,
          status: 429,
          code: 'ANTISPAM_LIMIT',
          error:
            'Сегодня ты уже сделала много глубоких разборов. Дай ответам улечься — доступ обновится завтра.',
        };
      }

      await supabase
        .from('users')
        .update({
          daily_requests_used: dailyUsed + 1,
          daily_requests_reset_at: todayKey,
        })
        .eq('id', user.id);

      return {
        allowed: true,
        isSubscriber: true,
        freeLeft: Number(user.free_deep_readings_left || 0),
        paidLeft: Number(user.paid_deep_readings_left || 0),
        dailyUsed: dailyUsed + 1,
      };
    }

    // Обычный пользователь: списываем 1 разбор (сначала бесплатный, потом платный)
    const freeLeft = Number(user.free_deep_readings_left || 0);
    const paidLeft = Number(user.paid_deep_readings_left || 0);

    if (freeLeft + paidLeft <= 0) {
      return {
        allowed: false,
        status: 402,
        code: 'NO_CREDITS',
        error:
          'Бесплатные разборы закончились. Выбери пакет или подписку, чтобы продолжить.',
      };
    }

    const nextFree = freeLeft > 0 ? freeLeft - 1 : freeLeft;
    const nextPaid = freeLeft > 0 ? paidLeft : Math.max(0, paidLeft - 1);

    await supabase
      .from('users')
      .update({
        free_deep_readings_left: nextFree,
        paid_deep_readings_left: nextPaid,
        daily_requests_used: dailyUsed + 1,
        daily_requests_reset_at: todayKey,
      })
      .eq('id', user.id);

    return {
      allowed: true,
      isSubscriber: false,
      freeLeft: nextFree,
      paidLeft: nextPaid,
      dailyUsed: dailyUsed + 1,
    };
  } catch {
    return {
      allowed: true,
      isSubscriber: false,
      freeLeft: 5,
      paidLeft: 0,
      dailyUsed: 0,
    };
  }
}