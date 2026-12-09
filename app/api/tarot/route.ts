import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';
import { TAROT_DECK } from '@/lib/tarot-and-daily';

export type SpreadKey =
  | 'between_us'
  | 'his_motives'
  | 'choice_ahead'
  | 'daily_advice'
  | 'custom_question';

const SPREAD_TITLES: Record<SpreadKey, string> = {
  between_us: 'Что между нами сейчас',
  his_motives: 'Его истинные мотивы и чувства',
  choice_ahead: 'Выбор / что дальше',
  daily_advice: 'Совет дня от карт',
  custom_question: 'Расклад на твой вопрос',
};

function pickCards(count: number, seedStr: string) {
  const seed = seedStr.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const pool = [...TAROT_DECK];
  const chosen = [];

  for (let i = 0; i < count && pool.length > 0; i++) {
    const idx =
      (seed + i * 3 + Math.floor(Math.random() * pool.length)) % pool.length;
    chosen.push(pool.splice(idx, 1)[0]);
  }
  return chosen;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      userId,
      spreadKey = 'between_us',
      question = '',
      userName = 'подруга',
    } = body || {};

    const key: SpreadKey =
      spreadKey in SPREAD_TITLES ? spreadKey : 'between_us';
    const cardCount = key === 'daily_advice' ? 1 : 3;
    const cleanQuestion = String(question || '').trim();

    const cards = pickCards(
      cardCount,
      `${userId || ''}:${key}:${cleanQuestion}:${Date.now()}`
    );

    const positions =
      key === 'between_us'
        ? ['Твоя энергия', 'Его энергия', 'Точка напряжения и шанс']
        : key === 'his_motives'
        ? ['Что видно снаружи', 'Что скрыто внутри', 'Куда это ведёт']
        : key === 'choice_ahead'
        ? [
            'Путь спокойствия и ясности',
            'Путь эмоций и риска',
            'Главный ориентир',
          ]
        : key === 'custom_question'
        ? ['Суть ситуации сейчас', 'Что скрыто или мешает', 'Главный совет карт']
        : ['Главный ключ дня'];

    let drawn = cards.map((c, index) => ({
      position: positions[index] || `Карта ${index + 1}`,
      id: c.id,
      name: c.name,
      arcana: c.arcana,
      meaning: c.uprightMeaning,
      loveHint: c.loveHint,
      advice: c.dailyAdvice,
    }));

    const supabase = getSupabaseAdminClient();
    let userMemory: Record<string, any> | null = null;
    let displayName = userName || 'подруга';

    if (userId) {
      try {
        const [{ data: dbUser }, { data: dbMem }] = await Promise.all([
          supabase.from('users').select('*').eq('id', userId).maybeSingle(),
          supabase
            .from('user_memory')
            .select('*')
            .eq('user_id', userId)
            .maybeSingle(),
        ]);
        if (dbUser) {
          displayName = dbUser.display_name || dbUser.first_name || displayName;
        }
        if (dbMem) userMemory = dbMem;
      } catch {
        // Продолжаем с переданными данными
      }
    }

    let synthesis = `${displayName}, в раскладе «${
      SPREAD_TITLES[key]
    }» ведущая карта — «${drawn[0].name}». ${drawn[0].loveHint} ${
      cleanQuestion
        ? `По твоему вопросу («${cleanQuestion}») важнее всего не торопить события и слушать, как откликается твоё состояние.`
        : ''
    }`.trim();

    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    if (geminiKey) {
      try {
        const astroText = userMemory?.astro_summary?.summary_text || '';
        const relContext = Array.isArray(userMemory?.relationships_context)
          ? userMemory.relationships_context
              .slice(-3)
              .map((r: any) => (typeof r === 'string' ? r : r?.summary || ''))
              .filter(Boolean)
              .join('; ')
          : '';
        const facts = Array.isArray(userMemory?.facts)
          ? userMemory.facts.slice(-4).join('; ')
          : '';

        const cardsBlock = drawn
          .map(
            (c, i) =>
              `${i + 1}. Позиция «${c.position}» — карта «${c.name}» (${c.arcana}). Базовый смысл: ${c.meaning}.`
          )
          .join('\n');

        const promptText = [
          'Ты LUNÉA — тёплая, чуткая подруга-таролог с бережным психологическим подходом.',
          'Общайся на «ты», живым русским языком, без канцелярита, без фраз «как ИИ», без пугающего фатализма и категоричных приказов.',
          '',
          `Имя: ${displayName}.`,
          astroText ? `Астро-профиль: ${astroText}.` : '',
          relContext ? `Контекст отношений из памяти: ${relContext}.` : '',
          facts ? `Недавние заметки: ${facts}.` : '',
          `Расклад: «${SPREAD_TITLES[key]}».`,
          `Вопрос пользователя: ${cleanQuestion || 'общий запрос на ясность прямо сейчас'}.`,
          '',
          'Выпавшие карты:',
          cardsBlock,
          '',
          'Верни ТОЛЬКО валидный JSON:',
          `- card_interpretations: массив ровно из ${drawn.length} строк — для каждой карты по порядку дай персональную трактовку (2–3 предложения) строго в её позиции и под заданный вопрос (если вопрос про работу, выбор или деньги — трактуй в этой теме, не своди всё к любви).`,
          '- synthesis: цельный, тёплый и глубокий итог расклада (4–6 предложений), который связывает все выпавшие карты между собой и даёт спокойный практический ориентир.',
        ]
          .filter(Boolean)
          .join('\n');

        const aiRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${encodeURIComponent(
            geminiKey
          )}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: promptText }] }],
              generationConfig: {
                temperature: 0.8,
                maxOutputTokens: 2048,
                responseMimeType: 'application/json',
                responseSchema: {
                  type: 'OBJECT',
                  properties: {
                    card_interpretations: {
                      type: 'ARRAY',
                      items: { type: 'STRING' },
                    },
                    synthesis: { type: 'STRING' },
                  },
                  required: ['card_interpretations', 'synthesis'],
                },
              },
            }),
          }
        );

        if (aiRes.ok) {
          const aiJson = await aiRes.json();
          const parts = Array.isArray(aiJson?.candidates?.[0]?.content?.parts)
            ? aiJson.candidates[0].content.parts
            : [];
          const rawText = parts
            .filter((p: any) => !p?.thought && typeof p?.text === 'string')
            .map((p: any) => p.text)
            .join('\n')
            .trim();
          const jsonMatch = rawText.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]);
            if (typeof parsed.synthesis === 'string' && parsed.synthesis.trim()) {
              synthesis = parsed.synthesis.trim();
            }
            if (Array.isArray(parsed.card_interpretations)) {
              drawn = drawn.map((card, idx) => ({
                ...card,
                loveHint:
                  typeof parsed.card_interpretations[idx] === 'string' &&
                  parsed.card_interpretations[idx].trim()
                    ? parsed.card_interpretations[idx].trim()
                    : card.loveHint,
              }));
            }
          }
        }
      } catch {
        // Оставляем базовую трактовку карт
      }
    }

    try {
      if (userId) {
        await supabase.from('readings').insert({
          user_id: userId,
          type: 'tarot',
          user_note: cleanQuestion || SPREAD_TITLES[key],
          ai_result: { spread_key: key, cards: drawn, synthesis },
        });

        const prevTarot = Array.isArray(userMemory?.recent_tarot)
          ? userMemory.recent_tarot
          : [];
        const newEntries = drawn.map((d) => ({
          card_name: d.name,
          spread: key,
          date: new Date().toISOString().slice(0, 10),
        }));

        await supabase.from('user_memory').upsert({
          user_id: userId,
          astro_summary: userMemory?.astro_summary || {},
          facts: userMemory?.facts || [],
          mood_history: userMemory?.mood_history || [],
          relationships_context: userMemory?.relationships_context || [],
          recent_tarot: [...newEntries, ...prevTarot].slice(0, 15),
          updated_at: new Date().toISOString(),
        });
      }
    } catch {
      // В режиме предпросмотра без внешней сети не прерываем ответ
    }

    return NextResponse.json({
      spreadTitle: SPREAD_TITLES[key],
      cards: drawn,
      synthesis,
    });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Tarot error' },
      { status: 500 }
    );
  }
}