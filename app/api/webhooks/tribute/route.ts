import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';

type OfferConfig = {
  key: 'sos' | 'week' | 'month' | 'year';
  title: string;
  days: number;
  sosCredits: number;
  priceRub: number;
};

const TRIBUTE_OFFERS: Record<'sos' | 'week' | 'month' | 'year', OfferConfig> = {
  sos: { key: 'sos', title: 'Искра · 5 разборов', days: 0, sosCredits: 5, priceRub: 149 },
  week: { key: 'week', title: 'Сумерки · 7 дней', days: 7, sosCredits: 0, priceRub: 239 },
  month: { key: 'month', title: 'Полнолуние · 1 месяц', days: 30, sosCredits: 0, priceRub: 449 },
  year: { key: 'year', title: 'Затмение · 1 год', days: 365, sosCredits: 0, priceRub: 2690 },
};

function verifySignature(rawBody: string, signature: string | null, apiKey: string): boolean {
  if (!signature || !apiKey) return false;
  const expected = crypto.createHmac('sha256', apiKey).update(rawBody).digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(signature, 'hex'));
  } catch {
    return expected.toLowerCase() === signature.toLowerCase();
  }
}

function resolveOffer(payload: Record<string, unknown>): OfferConfig | null {
  const name = String(
    payload.product_name || payload.subscription_name || payload.name || ''
  ).toLowerCase();

  if (name.includes('искр') || name.includes('sos')) return TRIBUTE_OFFERS.sos;
  if (name.includes('сумерк') || name.includes('week')) return TRIBUTE_OFFERS.week;
  if (name.includes('полнолун') || name.includes('month')) return TRIBUTE_OFFERS.month;
  if (name.includes('затмен') || name.includes('year')) return TRIBUTE_OFFERS.year;

  // Запасной вариант по сумме (Tribute обычно шлёт в копейках, например 14900)
  const rawAmount = Number(payload.amount || 0);
  const rub = rawAmount >= 10000 ? Math.round(rawAmount / 100) : Math.round(rawAmount);
  if (rub === 149) return TRIBUTE_OFFERS.sos;
  if (rub === 239) return TRIBUTE_OFFERS.week;
  if (rub === 449) return TRIBUTE_OFFERS.month;
  if (rub === 2690) return TRIBUTE_OFFERS.year;

  return null;
}

async function notifyUser(telegramId: number, text: string) {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  if (!botToken || !telegramId) return;
  try {
    await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: telegramId,
        text,
        parse_mode: 'HTML',
      }),
    });
  } catch {
    // не блокируем вебхук, если пуш не ушёл
  }
}

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const apiKey = process.env.TRIBUTE_API_KEY || '';
    const signature = req.headers.get('trbt-signature');

    if (apiKey && !verifySignature(rawBody, signature, apiKey)) {
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
    }

    const event = JSON.parse(rawBody) as {
      name?: string;
      payload?: Record<string, unknown>;
    };

    const eventName = String(event.name || '');
    const payload = event.payload || {};

    // Обрабатываем только успешные покупки цифровых товаров / подписок
    if (!['new_digital_product', 'new_subscription'].includes(eventName)) {
      return NextResponse.json({ ok: true, ignored: eventName });
    }

    const telegramUserId = Number(payload.telegram_user_id || 0);
    if (!telegramUserId) {
      return NextResponse.json({ ok: true, skipped: 'no_telegram_user_id' });
    }

    const offer = resolveOffer(payload);
    if (!offer) {
      return NextResponse.json({ ok: true, skipped: 'unknown_product' });
    }

    const supabase = getSupabaseAdminClient();
    const { data: user, error: userErr } = await supabase
      .from('users')
      .select('*')
      .eq('telegram_id', telegramUserId)
      .single();

    if (userErr || !user) {
      return NextResponse.json({ ok: true, skipped: 'user_not_found' });
    }

    if (offer.days > 0) {
      const currentExp = user.subscription_expires_at
        ? new Date(user.subscription_expires_at).getTime()
        : 0;
      const baseTime = currentExp > Date.now() ? currentExp : Date.now();
      const nextExpiresAt = new Date(baseTime + offer.days * 86400 * 1000).toISOString();

      await supabase
        .from('users')
        .update({
          plan_code: offer.key,
          subscription_expires_at: nextExpiresAt,
        })
        .eq('id', user.id);
    } else if (offer.sosCredits > 0) {
      const nextPaid = Number(user.paid_deep_readings_left || 0) + offer.sosCredits;
      await supabase
        .from('users')
        .update({
          paid_deep_readings_left: nextPaid,
        })
        .eq('id', user.id);
    }

    await supabase.from('orders').insert({
      user_id: user.id,
      product_code: offer.key,
      amount_rub: offer.priceRub,
      amount_stars: 0,
      payment_method: 'tribute',
      status: 'paid',
      meta: {
        provider: 'tribute',
        event: eventName,
        product_id: payload.product_id || null,
        product_name: payload.product_name || offer.title,
        raw_amount: payload.amount || null,
        currency: payload.currency || 'rub',
      },
    });

    await notifyUser(
      telegramUserId,
      offer.days > 0
        ? `✨ Оплата прошла! Тариф <b>${offer.title}</b> активирован. Возвращайся в LUNÉA — полный доступ уже открыт 🌙`
        : `✨ Оплата прошла! Начислено <b>+${offer.sosCredits} глубоких разборов</b> (${offer.title}). Возвращайся в LUNÉA 🌙`
    );

    return NextResponse.json({ ok: true, granted: offer.key });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Tribute webhook error' },
      { status: 500 }
    );
  }
}