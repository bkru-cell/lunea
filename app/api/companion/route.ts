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
    return NextResponse.json({ messages: [] });
  }

  try {
    const supabase = getSupabaseAdminClient();
    const { data, error } = await supabase
      .from('readings')
      .select('id, user_note, ai_result, created_at')
      .eq('user_id', userId)
      .eq('type', 'companion_chat')
      .order('created_at', { ascending: false })
      .limit(20);

    if (error || !Array.isArray(data)) {
      return NextResponse.json({ messages: [] });
    }

    const chronological = [...data].reverse();
    const messages: ChatMessage[] = [];

    for (const row of chronological) {
      if (row.user_note) {
        messages.push({
          id: `u-${row.id}`,
          role: 'user',
          content: String(row.user_note),
        });
      }
      const replyText =
        typeof row.ai_result === 'string'
          ? row.ai_result
          : row.ai_result?.reply;
      if (replyText) {
        messages.push({
          id: `a-${row.id}`,
          role: 'assistant',
          content: String(replyText),
        });
      }
    }

    return NextResponse.json({ messages });
  } catch {
    return NextResponse.json({ messages: [] });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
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
    let recentDialogLines: string[] = [];

    if (isRealUser) {
      try {
        const supabase = getSupabaseAdminClient();
        const [{ data: memData }, { data: chatRows }] = await Promise.all([
          supabase
            .from('user_memory')
            .select('*')
            .eq('user_id', userId)
            .maybeSingle(),
          supabase
            .from('readings')
            .select('user_note, ai_result, created_at')
            .eq('user_id', userId)
            .eq('type', 'companion_chat')
            .order('created_at', { ascending: false })
            .limit(6),
        ]);

        if (memData) dbMemory = memData;

        if (Array.isArray(chatRows) && chatRows.length > 0) {
          recentDialogLines = [...chatRows]
            .reverse()
            .flatMap((row) => {
              const lines: string[] = [];
              if (row.user_note) {
                lines.push(`Пользователь: ${String(row.user_note)}`);
              }
              const replyText =
                typeof row.ai_result === 'string'
                  ? row.ai_result
                  : row.ai_result?.reply;
              if (replyText) {
                lines.push(`LUNÉA: ${String(replyText)}`);
              }
              return lines;
            });
        }
      } catch {
        // Если БД временно недоступна, используем память из запроса
      }
    }

    const safeMemory =
      dbMemory || (memory && typeof memory === 'object' ? memory : {});

    const sunSign = safeMemory?.astro_summary?.sun || '';
    const astroText = safeMemory?.astro_summary?.summary_text || '';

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
      facts: updatedFacts,
      mood_history: updatedMoodHistory,
      updated_at: new Date().toISOString(),
    };

    if (isRealUser) {
      try {
        const supabase = getSupabaseAdminClient();

        await supabase.from('readings').insert({
          user_id: userId,
          type: 'companion_chat',
          user_note: cleanMessage,
          ai_result: { reply },
        });

        const { data: upserted } = await supabase
          .from('user_memory')
          .upsert({
            user_id: userId,
            astro_summary: safeMemory?.astro_summary || {},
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