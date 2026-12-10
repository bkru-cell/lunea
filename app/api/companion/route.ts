import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';
import { generateLuneaGeminiText } from '@/lib/gemini';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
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

    if (body?.userId && body.userId !== '00000000-0000-0000-0000-000000000001') {
      try {
        const supabaseCheck = getSupabaseAdminClient();
        const { data: u } = await supabaseCheck
          .from('users')
          .select('is_admin, plan_code, subscription_expires_at, companion_messages_used')
          .eq('id', body.userId)
          .maybeSingle();

        if (u && !u.is_admin) {
          const hasActiveSub =
            ['week', 'month', 'year'].includes(String(u.plan_code || '')) &&
            Boolean(u.subscription_expires_at) &&
            new Date(u.subscription_expires_at).getTime() > Date.now();

          if (!hasActiveSub && Number(u.companion_messages_used || 0) >= 5) {
            return NextResponse.json(
              {
                error:
                  'Бесплатные 5 сообщений в «Подружке 24/7» закончились. Оформи любую подписку для безлимитного общения ✨',
                limitReached: true,
              },
              { status: 402 }
            );
          }
        }
      } catch {
        // Не блокируем чат при временной ошибке БД
      }
    }
    const { userId, message, moodTag, memory } = body || {};

    if (!message || !String(message).trim()) {
      return NextResponse.json(
        { error: 'Введи сообщение для LUNÉA' },
        { status: 400 }
      );
    }

    const cleanMessage = String(message).trim();
    const isRealUser =
      Boolean(userId) && userId !== '00000000-0000-0000-0000-000000000001';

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
        // Если БД временно недоступна, используем память из запроса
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

    const prompt = [
      'Ты — LUNÉA, тёплый, бережный и глубокий AI-компаньон в Telegram Mini App (психология отношений, мягкая астрология и Таро как инструмент саморефлексии).',
      'Отвечай на русском языке на «ты», без канцелярита, 2–4 абзаца, поддерживающе, но честно и практично. Не повторяй приветствие, если диалог уже идёт.',
      astroText
        ? `Астро-сводка пользователя: ${astroText}.`
        : sunSign
          ? `Знак Солнца пользователя: ${sunSign}.`
          : '',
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
      `Новое сообщение пользователя: "${cleanMessage}"`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const fallbackReply = [
      `Я рядом и слышу тебя${
        moodTag
          ? ` — чувствуется, что сейчас в тебе много состояния «${moodTag}»`
          : ''
      }. Когда внутри накапливается напряжение, первый шаг — не требовать от себя мгновенных решений, а назвать то, что происходит прямо сейчас.`,
      lastCard
        ? `Не зря в твоём поле недавно звучала энергия карты «${lastCard}»: она напоминает, что ясность приходит через честный контакт со своими границами, а не через попытку угадать чужие мысли.`
        : 'Попробуй отделить факты от тревожных догадок: что именно уже сказано или сделано, а что пока существует только в твоих ожиданиях?',
      'Если хочешь, расскажи чуть подробнее, какая фраза или ситуация задела сильнее всего — разберём её спокойно и по шагам.',
    ].join('\n\n');

    const reply = await generateLuneaGeminiText(prompt, fallbackReply);

    const nowTs = Date.now();
    const updatedChatHistory: ChatMessage[] = [
      ...prevChatHistory,
      { id: `u-${nowTs}`, role: 'user', content: cleanMessage },
      { id: `a-${nowTs + 1}`, role: 'assistant', content: reply },
    ].slice(-40);

    const updatedAstroSummary = {
      ...existingAstro,
      _chat_history: updatedChatHistory,
    };

    const updatedFacts = [...factsList, cleanMessage.slice(0, 140)].slice(-12);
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

        if (userRow) {
          await supabase
            .from('users')
            .update({
              companion_messages_used:
                (userRow.companion_messages_used || 0) + 1,
              last_active_at: new Date().toISOString(),
            })
            .eq('id', userId);
        }
      } catch {
        // Не ломаем ответ пользователю, если запись в БД временно недоступна
      }
    }

    return NextResponse.json({
      reply,
      updatedFacts,
      memory: savedMemory,
    });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Ошибка Компаньона' },
      { status: 500 }
    );
  }
}