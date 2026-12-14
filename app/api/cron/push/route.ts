import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

const MORNING_TEXTS = [
  'Доброе утро, {name} 🌙\n\nТвоя карта дня уже ждёт тебя в LUNÉA. Отметь настроение и вытяни карту, чтобы поймать фокус на сегодня ✨',
  'Утро в LUNÉA, {name} ✨\n\nЗагляни на минуту: отметь своё состояние и посмотри, какая энергия ведёт тебя сегодня.',
];

const EVENING_TEXTS = [
  'Добрый вечер, {name} 🌙\n\nКак прошёл твой день? Если что-то осталось на душе или хочется разобрать переписку — «Подружка 24/7» рядом.',
  'Время выдохнуть, {name} ✨\n\nПодведи мягкий итог дня в LUNÉA или спроси Таро о том, что волнует перед сном.',
];

function pickText(list: string[], name: string) {
  const dayIndex = new Date().getUTCDate() % list.length;
  return list[dayIndex].replace('{name}', name);
}

async function handlePush(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const authHeader = req.headers.get('authorization');
    const querySecret = req.nextUrl.searchParams.get('secret');
    if (authHeader !== `Bearer ${cronSecret}` && querySecret !== cronSecret) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
  }

  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  if (!botToken) {
    return NextResponse.json(
      { error: 'TELEGRAM_BOT_TOKEN is not configured' },
      { status: 500 }
    );
  }

  const typeParam = req.nextUrl.searchParams.get('type');
  const type = typeParam === 'evening' ? 'evening' : 'morning';
  const testTgId = req.nextUrl.searchParams.get('testTgId');
  const column =
    type === 'evening' ? 'push_evening_enabled' : 'push_morning_enabled';

  try {
    const supabase = getSupabaseAdminClient();
    let query = supabase
      .from('users')
      .select('telegram_id, display_name, first_name, plan_code, subscription_expires_at')
      .not('telegram_id', 'is', null);

    if (testTgId) {
      query = query.eq('telegram_id', Number(testTgId));
    } else {
      query = query.eq(column, true);
    }

    const { data: users, error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const recipients = (users || []).filter((u) => Number(u.telegram_id) > 0);
    let sent = 0;
    let failed = 0;

    for (const u of recipients) {
      const name = String(u.display_name || u.first_name || 'подруга').trim();
      let text = pickText(
        type === 'evening' ? EVENING_TEXTS : MORNING_TEXTS,
        name
      );

      if (
        type === 'morning' &&
        ['week', 'month', 'year'].includes(String(u.plan_code || '')) &&
        u.subscription_expires_at
      ) {
        const msLeft = new Date(u.subscription_expires_at).getTime() - Date.now();
        if (msLeft > 0 && msLeft <= 24 * 60 * 60 * 1000) {
          text +=
            '\n\n⏳ Напоминание: твоя подписка LUNÉA заканчивается в ближайшие 24 часа. Продли её в приложении, чтобы доступ к безлимитным разборам не прерывался ✨';
        }
      }

      try {
        const res = await fetch(
          `https://api.telegram.org/bot${botToken}/sendMessage`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chat_id: Number(u.telegram_id),
              text,
              reply_markup: {
                inline_keyboard: [
                  [
                    {
                      text: 'Открыть LUNÉA ✨',
                      web_app: { url: (process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin).replace(/\/+$/, '') },
                    },
                  ],
                ],
              },
            }),
          }
        );

        if (res.ok) {
          sent += 1;
        } else {
          failed += 1;
        }
      } catch {
        failed += 1;
      }

      // Небольшая пауза, чтобы не упереться в лимиты Telegram API
      await new Promise((r) => setTimeout(r, 40));
    }

    return NextResponse.json({
      ok: true,
      type,
      total: recipients.length,
      sent,
      failed,
    });
  } catch (e: unknown) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Push cron failed' },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  return handlePush(req);
}

export async function POST(req: NextRequest) {
  return handlePush(req);
}