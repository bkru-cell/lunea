import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';
import { generateLuneaGeminiText } from '@/lib/gemini';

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
    const safeMemory = memory && typeof memory === 'object' ? memory : null;

    const sunSign = safeMemory?.astro_summary?.sun || '';
    const recentTarotList = Array.isArray(safeMemory?.recent_tarot)
      ? safeMemory.recent_tarot
      : [];
    const lastCard =
      recentTarotList.length > 0 ? recentTarotList[0]?.card_name || null : null;

    const factsList = Array.isArray(safeMemory?.facts) ? safeMemory.facts : [];
    const factsContext =
      factsList.length > 0 ? factsList.slice(-5).join('; ') : 'пока не указаны';

    const prompt = [
      'Ты — LUNÉA, тёплый, бережный и глубокий AI-компаньон в Telegram Mini App (психология отношений, мягкая астрология и Таро как инструмент саморефлексии).',
      'Отвечай на русском языке, без канцелярита, 3–5 абзацев, поддерживающе, но честно и практично.',
      sunSign ? `Знак Солнца пользователя: ${sunSign}.` : '',
      lastCard ? `Недавняя карта дня: ${lastCard}.` : '',
      moodTag ? `Текущее настроение: ${moodTag}.` : '',
      `Контекст о пользователе: ${factsContext}.`,
      `Сообщение пользователя: "${cleanMessage}"`,
    ]
      .filter(Boolean)
      .join('\n');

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

    if (userId && userId !== '00000000-0000-0000-0000-000000000001') {
      try {
        const supabase = getSupabaseAdminClient();

        const updatedFacts = [...factsList, cleanMessage.slice(0, 140)].slice(
          -12
        );
        const moodHistory = Array.isArray(safeMemory?.mood_history)
          ? safeMemory.mood_history
          : [];
        const updatedMoodHistory = moodTag
          ? [
              ...moodHistory,
              { mood: moodTag, at: new Date().toISOString() },
            ].slice(-20)
          : moodHistory;

        await supabase.from('user_memory').upsert({
          user_id: userId,
          astro_summary: safeMemory?.astro_summary || {},
          relationships_context: safeMemory?.relationships_context || [],
          facts: updatedFacts,
          recent_tarot: recentTarotList,
          mood_history: updatedMoodHistory,
          updated_at: new Date().toISOString(),
        });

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
      updatedFacts: [...factsList, cleanMessage.slice(0, 140)].slice(-12),
    });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Ошибка Компаньона' },
      { status: 500 }
    );
  }
}
