import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';
import { OFFERS, PlanOfferKey } from '@/app/api/orders/route';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { userId, telegramId, offerKey } = body || {};

    const offer = OFFERS[offerKey as PlanOfferKey];
    if (!offer) {
      return NextResponse.json({ error: 'Неизвестный тариф' }, { status: 400 });
    }

    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    if (!botToken) {
      return NextResponse.json(
        { error: 'Не настроен TELEGRAM_BOT_TOKEN' },
        { status: 500 }
      );
    }

    const payload = JSON.stringify({
      u: userId || '',
      tg: telegramId || 0,
      k: offerKey,
    });

    const tgRes = await fetch(
      `https://api.telegram.org/bot${botToken}/createInvoiceLink`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: offer.title,
          description:
            offer.days > 0
              ? `Безлимитный доступ LUNÉA на ${offer.days} дн.`
              : `Пакет ${offer.sosCredits} глубоких разборов LUNÉA`,
          payload,
          currency: 'XTR',
          prices: [{ label: offer.title, amount: offer.priceStars }],
        }),
      }
    );

    const tgData = await tgRes.json();
    if (!tgRes.ok || !tgData.ok || !tgData.result) {
      return NextResponse.json(
        { error: tgData.description || 'Не удалось создать счёт в Telegram Stars' },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      invoiceUrl: tgData.result as string,
      offer,
    });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Stars invoice error' },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  try {
    const userId = req.nextUrl.searchParams.get('userId');
    if (!userId) {
      return NextResponse.json({ error: 'userId required' }, { status: 400 });
    }

    const supabase = getSupabaseAdminClient();
    const { data: user, error } = await supabase
      .from('users')
      .select('*')
      .eq('id', userId)
      .single();

    if (error || !user) {
      return NextResponse.json({ error: 'Пользователь не найден' }, { status: 404 });
    }

    return NextResponse.json({ ok: true, user });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Fetch user error' },
      { status: 500 }
    );
  }
}