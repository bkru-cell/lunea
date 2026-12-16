export const maxDuration = 60;

import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';
import { fetchGeminiWithFallback } from '@/lib/gemini';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

interface IncomingImage {
  mimeType: string;
  data: string;
}

async function generateMultimodalReply(
  prompt: string,
  images: IncomingImage[],
  fallbackReply: string
): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return fallbackReply;

  try {
    const parts: Array<Record<string, unknown>> = [{ text: prompt }];
    for (const img of images.slice(0, 5)) {
      if (img?.data && img?.mimeType) {
        parts.push({
          inlineData: {
            mimeType: img.mimeType,
            data: img.data,
          },
        });
      }
    }

    const res = await fetchGeminiWithFallback(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig: {
            temperature: 0.75,
            maxOutputTokens: images.length > 0 ? 3200 : 1500,
          },
        }),
      }
    );

    if (!res.ok) return fallbackReply;
    const data = await res.json();
    const text =
      data?.candidates?.[0]?.content?.parts
        ?.filter((p: { thought?: boolean; text?: string }) => !p?.thought && typeof p?.text === 'string')
        .map((p: { text?: string }) => p?.text || '')
        .join('')
        .trim() || '';
    return text || fallbackReply;
  } catch {
    return fallbackReply;
  }
}

export async function GET(req: NextRequest) {
  const userId = req.nextUrl.searchParams.get('userId');
  if (!userId || userId === '00000000-0000-0000-0000-000000000001') {
    return NextResponse.json(
      { messages: [] },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const supabase = getSupabaseAdminClient();
    const { data } = await supabase
      .from('user_memory')
      .select('astro_summary')
      .eq('user_id', userId)
      .maybeSingle();

    const saved = data?.astro_summary?._chat_history;
    const messages: ChatMessage[] = Array.isArray(saved) ? saved : [];

    return NextResponse.json(
      { messages },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json(
      { messages: [] },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { userId, message, moodTag, memory } = body || {};
    const rawImages: IncomingImage[] = Array.isArray(body?.images)
      ? body.images.slice(0, 5).filter((i: IncomingImage) => i?.data && i?.mimeType)
      : [];
    const hasImages = rawImages.length > 0;

    const cleanMessage = String(message || '').trim();
    if (!cleanMessage && !hasImages) {
      return NextResponse.json(
        { error: 'Введи сообщение или прикрепи фото для LUNÉA' },
        { status: 400 }
      );
    }

    const isRealUser =
      Boolean(userId) && userId !== '00000000-0000-0000-0000-000000000001';

    let shouldDeductReading = false;
    let deductFromFree = false;
    let currentFreeLeft = 0;
    let currentPaidLeft = 0;

    // Обычная текстовая переписка — бесплатно.
    // Прикрепление 1–5 фото/файлов стоит 1 разбор (кроме безлимитных подписок и админа).
    if (hasImages && isRealUser) {
      const supabaseCheck = getSupabaseAdminClient();
      const { data: u } = await supabaseCheck
        .from('users')
        .select(
          'is_admin, plan_code, subscription_expires_at, free_deep_readings_left, paid_deep_readings_left'
        )
        .eq('id', userId)
        .maybeSingle();

      if (u && !u.is_admin) {
        const hasActiveSub =
          ['week', 'month', 'year'].includes(String(u.plan_code || '')) &&
          Boolean(u.subscription_expires_at) &&
          new Date(u.subscription_expires_at).getTime() > Date.now();

        if (!hasActiveSub) {
          currentFreeLeft = Number(u.free_deep_readings_left || 0);
          currentPaidLeft = Number(u.paid_deep_readings_left || 0);

          if (currentFreeLeft + currentPaidLeft <= 0) {
            return NextResponse.json(
              {
                error:
                  'Отправка фото в чат стоит 1 разбор, а у тебя они закончились. Пополни баланс или оформи подписку ✨',
                limitReached: true,
              },
              { status: 402 }
            );
          }

          shouldDeductReading = true;
          deductFromFree = currentFreeLeft > 0;
        }
      }
    }

    let dbMemory: Record<string, any> | null = null;
    if (isRealUser) {
      try {
        const supabase = getSupabaseAdminClient();
        const { data } = await supabase
          .from('user_memory')
          .select('*')
          .eq('user_id', userId)
          .maybeSingle();
        if (data) dbMemory = data;
      } catch {
        // fallback на память из запроса
      }
    }

    const safeMemory =
      dbMemory || (memory && typeof memory === 'object' ? memory : {});

    const existingAstro =
      safeMemory?.astro_summary && typeof safeMemory.astro_summary === 'object'
        ? safeMemory.astro_summary
        : {};
    const prevChatHistory: ChatMessage[] = Array.isArray(
      existingAstro._chat_history
    )
      ? existingAstro._chat_history
      : [];

    const recentDialogLines = prevChatHistory
      .slice(-12)
      .map(
        (m) => `${m.role === 'user' ? 'Пользователь' : 'LUNÉA'}: ${m.content}`
      );

    const sunSign = existingAstro.sun || '';
    const astroText = existingAstro.summary_text || '';

    const recentTarotList = Array.isArray(safeMemory?.recent_tarot)
      ? safeMemory.recent_tarot
      : [];
    const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    const recentCards3Days = recentTarotList
      .filter((c: any) => !c?.date || String(c.date) >= threeDaysAgo)
      .slice(0, 5)
      .map((c: any) => c?.card_name)
      .filter(Boolean);
    const lastCard =
      recentCards3Days[0] || recentTarotList[0]?.card_name || null;

    const relationshipsList = Array.isArray(safeMemory?.relationships_context)
      ? safeMemory.relationships_context
      : [];
    const relationshipsContext =
      relationshipsList.length > 0
        ? relationshipsList
            .slice(-5)
            .map((r: any) =>
              typeof r === 'string'
                ? r
                : r?.summary || r?.name || JSON.stringify(r)
            )
            .join('; ')
        : '';

    const factsList = Array.isArray(safeMemory?.facts) ? safeMemory.facts : [];
    const factsContext =
      factsList.length > 0 ? factsList.slice(-8).join('; ') : 'пока не указаны';

    const effectiveUserText =
      cleanMessage || 'Посмотри, пожалуйста, прикреплённые фото и дай разбор.';

    const prompt = [
      'Ты — LUNÉA, тёплый, бережный и глубокий AI-компаньон в Telegram Mini App (психология отношений, бытовые и бьюти-вопросы, мягкая астрология и Таро).',
      'Отвечай на русском языке на «ты», без канцелярита, 2–4 абзаца, поддерживающе, честно и практично. Не повторяй приветствие, если диалог уже идёт.',
      !hasImages
        ? 'Если в диалоге обсуждаются отношения, сомнения, переписка или выбор, примерно раз в 3–4 сообщения мягко и естественно (одним коротким предложением в конце, без навязчивости и рекламы) предложи заглянуть в глубокий разбор: скинуть скриншот переписки во вкладке «Отношения» или через скрепку 📎, сделать расклад Таро или проверить совместимость.'
        : '',
      hasImages
        ? `Пользователь прикрепил ${rawImages.length} фото/скриншот(а). ВНИМАТЕЛЬНО рассмотри каждое изображение в деталях:
- Если это скриншот(ы) переписки: прочитай КАЖДОЕ сообщение сверху вниз в хронологическом порядке (от 1-го к последнему). Чётко различай реплики пользователя (обычно справа) и собеседника (обычно слева), не путай авторов. Обрати внимание на время отправки, паузы, длину ответов, смайлы/точки, уход от вопросов и смену тона. Обязательно процитируй 2–3 реальные ключевые фразы со скрина в кавычках, разбери скрытый подтекст и динамику диалога, и если уместно — предложи 1–2 живых варианта ответа.
- Если это обычное фото (вещь, образ, документ, заметка): сначала конкретно перечисли детали, надписи и нюансы, которые видишь, и дай содержательный ответ по запросу.
Никогда не отвечай общими шаблонными фразами — опирайся только на реальные детали с изображений.`
        : '',
      astroText
        ? `Астро-сводка пользователя: ${astroText}.`
        : sunSign
          ? `Знак Солнца пользователя: ${sunSign}.`
          : '',
      existingAstro?._matrix_summary ? `Матрица судьбы пользователя (точные расчётные числа): ${existingAstro._matrix_summary}.` : '',
      relationshipsContext
        ? `Контекст отношений и близких: ${relationshipsContext}.`
        : '',
      recentCards3Days.length > 0
        ? `Вытянутые карты за последние 3 дня: ${recentCards3Days.join(', ')}.`
        : '',
      moodTag ? `Текущее настроение: ${moodTag}.` : '',
      `Факты из прошлых диалогов: ${factsContext}.`,
      recentDialogLines.length > 0
        ? `Последние сообщения текущего диалога:\n${recentDialogLines.join('\n')}`
        : '',
      `Новое сообщение пользователя: "${effectiveUserText}"`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const fallbackReply = [
      `Я рядом и слышу тебя${
        moodTag
          ? ` — чувствуется, что сейчас в тебе много состояния «${moodTag}»`
          : ''
      }.`,
      lastCard
        ? `В твоём поле недавно звучала энергия карты «${lastCard}»: она напоминает, что ясность приходит через спокойный взгляд на факты.`
        : 'Попробуй чуть подробнее описать, что именно для тебя сейчас важнее всего — разберёмся вместе шаг за шагом.',
    ].join('\n\n');

    const reply = hasImages
      ? await generateMultimodalReply(prompt, rawImages, '')
      : await generateMultimodalReply(prompt, [], fallbackReply);

    if (hasImages && !reply) {
      return NextResponse.json(
        {
          error:
            'Не удалось рассмотреть фото с первого раза (сервер ИИ перегружен). Разбор не списался — попробуй отправить ещё раз через пару секунд.',
        },
        { status: 503 }
      );
    }

    const historyUserText = hasImages
      ? `${cleanMessage ? `${cleanMessage}\n` : ''}[📷 Прикреплено фото: ${rawImages.length}]`
      : cleanMessage;

    const nowTs = Date.now();
    const updatedChatHistory: ChatMessage[] = [
      ...prevChatHistory,
      { id: `u-${nowTs}`, role: 'user', content: historyUserText },
      { id: `a-${nowTs + 1}`, role: 'assistant', content: reply },
    ].slice(-40);

    const updatedAstroSummary = {
      ...existingAstro,
      _chat_history: updatedChatHistory,
    };

    const updatedFacts = cleanMessage
      ? [...factsList, cleanMessage.slice(0, 140)].slice(-12)
      : factsList;
    const moodHistory = Array.isArray(safeMemory?.mood_history)
      ? safeMemory.mood_history
      : [];
    const updatedMoodHistory = moodTag
      ? [...moodHistory, { mood: moodTag, at: new Date().toISOString() }].slice(
          -20
        )
      : moodHistory;

    let savedMemory = {
      ...safeMemory,
      user_id: userId,
      astro_summary: updatedAstroSummary,
      facts: updatedFacts,
      mood_history: updatedMoodHistory,
      updated_at: new Date().toISOString(),
    };

    let updatedUser = null;

    if (isRealUser) {
      try {
        const supabase = getSupabaseAdminClient();

        const { data: upserted } = await supabase
          .from('user_memory')
          .upsert({
            user_id: userId,
            astro_summary: updatedAstroSummary,
            relationships_context: relationshipsList,
            facts: updatedFacts,
            recent_tarot: recentTarotList,
            mood_history: updatedMoodHistory,
            updated_at: new Date().toISOString(),
          })
          .select('*')
          .single();

        if (upserted) savedMemory = upserted;

        const { data: userRow } = await supabase
          .from('users')
          .select('companion_messages_used')
          .eq('id', userId)
          .maybeSingle();

        const userPatch: Record<string, unknown> = {
          companion_messages_used: (userRow?.companion_messages_used || 0) + 1,
          last_active_at: new Date().toISOString(),
        };

        if (shouldDeductReading) {
          if (deductFromFree) {
            userPatch.free_deep_readings_left = Math.max(0, currentFreeLeft - 1);
          } else {
            userPatch.paid_deep_readings_left = Math.max(0, currentPaidLeft - 1);
          }
        }

        const { data: savedUser } = await supabase
          .from('users')
          .update(userPatch)
          .eq('id', userId)
          .select('*')
          .single();

        if (savedUser) updatedUser = savedUser;
      } catch {
        // Не ломаем ответ при временной ошибке БД
      }
    }

    return NextResponse.json({
      reply,
      updatedFacts,
      memory: savedMemory,
      user: updatedUser,
    });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Ошибка Компаньона' },
      { status: 500 }
    );
  }
}