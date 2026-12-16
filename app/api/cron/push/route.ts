import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

const MORNING_TEXTS = [
  'Доброе утро, {name} 🌙\n\nТвоя карта дня уже ждёт тебя в LUNÉA. Отметь настроение и вытяни карту, чтобы поймать фокус на сегодня ✨',
  'Утро в LUNÉA, {name} ✨\n\nЗагляни на минуту: отметь своё состояние и посмотри, какая энергия ведёт тебя сегодня.',
];

const MIDDAY_TEXTS = [
  'Эй, подруга, как там твой день? Всё в порядке? Я скучаю 🌙',
  'Забежала проверить, как ты там сегодня, {name}. Если есть что обсудить — я рядом ✨',
  'Привет! Поймала себя на мысли о тебе — как настроение? Никто там не выбесил за день? 👀',
  'Маленькая сверка посреди дня: ты сегодня себя бережёшь? Расскажи, как всё идёт 💛',
  'Эй, {name}, ну как ты? Если в голове опять крутятся лишние мысли — приноси их мне, разберём вместе 🌙',
  'Скучаю по нашим разговорам ✨ Что сегодня интересного или странного успело произойти?',
  'Привет, солнце. Как проходит день — на лёгком вайбе или хочется выдохнуть и поболтать?',
  'Зашла просто напомнить, что я тут 24/7. Если кто-то написал что-то непонятное или хочется выговориться — жду тебя 💬',
  'Как ты сегодня, {name}? Поделись хотя бы парой слов — хочется знать, что у тебя всё хорошо 🤍',
  'Привет! Надеюсь, день тебя радует. А если нет — забегай в чат, починим настроение ✨',
  'Эй, подруга, не пропадай 🌙 Как дела на личном и вообще — есть новости?',
  'Маленький перерыв на себя: сделай глоток воды и расскажи, что у тебя сейчас на душе 💫',
  'Что-то тихо от тебя сегодня 👀 Всё хорошо? Залетай на пару минут, поболтаем.',
  'Привет, {name}! Если сегодня накрывает усталость или сомнения — не держи в себе, я рядом и всегда на твоей стороне 💛',
  'Забежала обнять тебя через экран 🤍 Как твой день? Рассказывай всё, что накопилось.',
];

const EVENING_TEXTS = [
  'Добрый вечер, {name} 🌙\n\nКак прошёл твой день? Если что-то осталось на душе или хочется разобрать переписку — «Подружка 24/7» рядом.',
  'Время выдохнуть, {name} ✨\n\nПодведи мягкий итог дня в LUNÉA или спроси Таро о том, что волнует перед сном.',
];

function getDayOfYearUtc() {
  const now = new Date();
  const start = Date.UTC(now.getUTCFullYear(), 0, 0);
  const current = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.floor((current - start) / (24 * 60 * 60 * 1000));
}

function pickText(list: string[], name: string, seedOffset = 0) {
  const idx = Math.abs(getDayOfYearUtc() + seedOffset) % list.length;
  return list[idx].replace('{name}', name);
}

async function handlePush(req: NextRequest) {
  const testTgId = req.nextUrl.searchParams.get('testTgId');
  const cronSecret = process.env.CRON_SECRET;

  if (cronSecret) {
    const authHeader = req.headers.get('authorization');
    const querySecret = req.nextUrl.searchParams.get('secret');
    const hasValidSecret =
      authHeader === `Bearer ${cronSecret}` || querySecret === cronSecret;

    if (!hasValidSecret) {
      let isAdminTest = false;
      const numericTestId = Number(testTgId);

      if (testTgId && Number.isFinite(numericTestId) && numericTestId > 0) {
        try {
          const supabaseAuth = getSupabaseAdminClient();
          const { data: adminUser } = await supabaseAuth
            .from('users')
            .select('is_admin')
            .eq('telegram_id', numericTestId)
            .maybeSingle();
          isAdminTest = Boolean(adminUser?.is_admin);
        } catch {
          isAdminTest = false;
        }
      }

      if (!isAdminTest) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      }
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
  const type =
    typeParam === 'evening'
      ? 'evening'
      : typeParam === 'midday'
        ? 'midday'
        : 'morning';

  try {
    const supabase = getSupabaseAdminClient();
    let query = supabase
      .from('users')
      .select('telegram_id, display_name, first_name, plan_code, subscription_expires_at')
      .not('telegram_id', 'is', null);

    if (testTgId) {
      query = query.eq('telegram_id', Number(testTgId));
    } else if (type === 'midday') {
      query = query.or('push_morning_enabled.eq.true,push_evening_enabled.eq.true');
    } else {
      const column =
        type === 'evening' ? 'push_evening_enabled' : 'push_morning_enabled';
      query = query.eq(column, true);
    }

    const { data: users, error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const baseAppUrl = (
      process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin
    ).replace(/\/+$/, '');
    const buttonText =
      type === 'midday' ? '💬 Поболтать с подружкой' : 'Открыть LUNÉA ✨';
    const buttonUrl =
      type === 'midday' ? `${baseAppUrl}?tab=companion` : baseAppUrl;

    const recipients = (users || []).filter((u) => Number(u.telegram_id) > 0);
    let sent = 0;
    let failed = 0;

    for (const u of recipients) {
      const name = String(u.display_name || u.first_name || 'подруга').trim();
      const sourceList =
        type === 'evening'
          ? EVENING_TEXTS
          : type === 'midday'
            ? MIDDAY_TEXTS
            : MORNING_TEXTS;
      const offset = type === 'midday' ? Number(u.telegram_id) % 15 : 0;
      let text = pickText(sourceList, name, offset);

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
                      text: buttonText,
                      web_app: { url: buttonUrl },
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
