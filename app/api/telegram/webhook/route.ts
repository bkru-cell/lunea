import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';
import { OFFERS, PlanOfferKey } from '@/app/api/orders/route';

const FALLBACK_ADMIN_IDS = [685230653];

function isAdminTelegramId(tgId: number): boolean {
  if (!tgId) return false;
  const fromEnv = (process.env.ADMIN_TELEGRAM_IDS || '')
    .split(',')
    .map((x) => Number(x.trim()))
    .filter((n) => Number.isFinite(n) && n > 0);
  const allowed = fromEnv.length > 0 ? fromEnv : FALLBACK_ADMIN_IDS;
  return allowed.includes(tgId);
}

async function tgCall(botToken: string, method: string, body: Record<string, unknown>) {
  await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export async function POST(req: NextRequest) {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  if (!botToken) {
    return NextResponse.json({ ok: false, error: 'No bot token' }, { status: 500 });
  }

  try {
    const update = await req.json();

    // 1. Обязательное подтверждение платежа (в течение 10 секунд)
    if (update?.pre_checkout_query) {
      const pcq = update.pre_checkout_query;
      let valid = false;
      try {
        const parsed = JSON.parse(pcq.invoice_payload || '{}');
        valid = Boolean(OFFERS[parsed.k as PlanOfferKey]);
      } catch {
        valid = false;
      }

      await tgCall(botToken, 'answerPreCheckoutQuery', {
        pre_checkout_query_id: pcq.id,
        ok: valid,
        ...(valid ? {} : { error_message: 'Тариф больше не доступен' }),
      });

      return NextResponse.json({ ok: true });
    }

    // 1.2. Ответ админа свайпом (reply) на обращение в поддержку
    const replyTo = update?.message?.reply_to_message;
    const senderId = Number(update?.message?.from?.id || 0);
    if (replyTo && isAdminTelegramId(senderId)) {
      const sourceText = String(replyTo.text || replyTo.caption || '');
      const uidMatch = sourceText.match(/#uid_(\d+)/);
      if (uidMatch) {
        const targetUserId = Number(uidMatch[1]);
        const adminReplyText = String(update.message.text || update.message.caption || '').trim();
        const adminPhotos = Array.isArray(update.message.photo) ? update.message.photo : [];

        if (adminPhotos.length > 0) {
          const bestPhoto = adminPhotos[adminPhotos.length - 1];
          await tgCall(botToken, 'sendPhoto', {
            chat_id: targetUserId,
            photo: bestPhoto.file_id,
            caption: adminReplyText
              ? `💬 Ответ техподдержки LUNÉA:\n\n${adminReplyText}`
              : '💬 Ответ техподдержки LUNÉA',
          });
        } else if (adminReplyText) {
          await tgCall(botToken, 'sendMessage', {
            chat_id: targetUserId,
            text: `💬 Ответ техподдержки LUNÉA:\n\n${adminReplyText}`,
          });
        }

        await tgCall(botToken, 'sendMessage', {
          chat_id: senderId,
          text: `✅ Ответ отправлен пользователю #uid_${targetUserId}`,
        });

        return NextResponse.json({ ok: true });
      }
    }

    // 1.5. Приветствие при нажатии /start в боте
    const msgText = String(update?.message?.text || '').trim();
    const chatId = update?.message?.chat?.id;
    if (chatId && msgText.startsWith('/start')) {
      const firstName = String(update?.message?.from?.first_name || '').trim();
      const greeting = firstName ? `Привет, ${firstName} 🌙` : 'Привет 🌙';
      const welcomeText = [
        `${greeting} Добро пожаловать в **LUNÉA** — твою AI-подружку 24/7, Таро и астрологию.`,
        '',
        'Что тебя ждёт внутри:',
        '• Карта дня и прогноз под твоё настроение',
        '• Разбор переписок по скриншотам и совместимость любых пар',
        '• Натальная карта — своя и любого человека',
        '• Бесплатный чат 24/7 и разбор фото',
        '',
        'Нажми кнопку ниже, чтобы открыть приложение ✨',
      ].join('\n');

      await tgCall(botToken, 'sendMessage', {
        chat_id: chatId,
        text: welcomeText,
        parse_mode: 'Markdown',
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
      });

      return NextResponse.json({ ok: true });
    }

    // 2. Успешная оплата Telegram Stars
    const payment = update?.message?.successful_payment;
    if (payment) {
      let parsed: { u?: string; tg?: number; k?: string } = {};
      try {
        parsed = JSON.parse(payment.invoice_payload || '{}');
      } catch {
        parsed = {};
      }

      const offer = OFFERS[parsed.k as PlanOfferKey];
      if (!offer) {
        return NextResponse.json({ ok: true });
      }

      const supabase = getSupabaseAdminClient();
      const fromTgId = update?.message?.from?.id || parsed.tg;
      const chargeId = payment.telegram_payment_charge_id || null;

      if (chargeId) {
        const { data: existing } = await supabase
          .from('orders')
          .select('id')
          .eq('external_payment_id', chargeId)
          .limit(1);
        if (existing && existing.length > 0) {
          return NextResponse.json({ ok: true });
        }
      }

      let userRow = null;
      if (parsed.u) {
        const { data } = await supabase
          .from('users')
          .select('*')
          .eq('id', parsed.u)
          .single();
        userRow = data;
      }
      if (!userRow && fromTgId) {
        const { data } = await supabase
          .from('users')
          .select('*')
          .eq('telegram_id', fromTgId)
          .single();
        userRow = data;
      }

      if (userRow) {
        const currentExpiryMs = userRow.subscription_expires_at
          ? new Date(userRow.subscription_expires_at).getTime()
          : 0;
        const baseMs = Math.max(
          Date.now(),
          Number.isFinite(currentExpiryMs) ? currentExpiryMs : 0
        );

        const nextExpiresAt =
          offer.days > 0
            ? new Date(baseMs + offer.days * 24 * 60 * 60 * 1000).toISOString()
            : userRow.subscription_expires_at || null;

        const nextPlanCode =
          offer.days > 0
            ? offer.planCode
            : userRow.plan_code === 'free'
            ? 'sos'
            : userRow.plan_code;

        const nextPaidReadings =
          (userRow.paid_deep_readings_left || 0) + offer.sosCredits;

        const starsPaid = Number(payment.total_amount || offer.priceStars);

        const { error: orderErr } = await supabase.from('orders').insert({
          user_id: userRow.id,
          product_code: offer.planCode,
          amount_rub: offer.priceRub,
          amount_stars: starsPaid,
          payment_method: 'stars',
          status: 'paid',
          external_payment_id: chargeId,
          meta: {
            title: offer.title,
            plan_code: offer.planCode,
            amount_byn: offer.priceByn,
            amount_rub: offer.priceRub,
            stars: starsPaid,
            telegram_payment_charge_id: chargeId,
          },
        });

        if (orderErr) {
          console.error('Order insert error:', orderErr);
        }

        await supabase
          .from('users')
          .update({
            plan_code: nextPlanCode,
            subscription_expires_at: nextExpiresAt,
            paid_deep_readings_left: nextPaidReadings,
          })
          .eq('id', userRow.id);
      }

      if (fromTgId) {
        await tgCall(botToken, 'sendMessage', {
          chat_id: fromTgId,
          text: `✨ Оплата прошла успешно!\nТариф «${offer.title}» уже активирован в LUNÉA.`,
        });
      }

      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Telegram webhook error:', error);
    return NextResponse.json({ ok: true });
  }
}