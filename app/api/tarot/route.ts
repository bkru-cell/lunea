import { consumeReadingOrCheckLimit } from '@/lib/limits';
import { fetchGeminiWithFallback } from '@/lib/gemini';
export const maxDuration = 60;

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
  const seed = seedStr
    .split('')
    .reduce((acc, ch, i) => acc + ch.charCodeAt(0) * (i + 1), 0);
  const pool = [...TAROT_DECK];
  const chosen = [];

  for (let i = 0; i < count && pool.length > 0; i++) {
    const idx =
      (seed + i * 7 + Math.floor(Math.random() * pool.length)) % pool.length;
    chosen.push(pool.splice(idx, 1)[0]);
  }
  return chosen;
}

function safeParseJson(raw: string): Record<string, any> | null {
  const cleaned = raw
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  const match = cleaned.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    return JSON.parse(match[0]);
  } catch {
    try {
      const escaped = match[0].replace(/[\u0000-\u0019]+/g, ' ');
      return JSON.parse(escaped);
    } catch {
      return null;
    }
  }
}

export async function POST(req: NextRequest) {
  try {
        const body = await req.json();

    const limitCheck = await consumeReadingOrCheckLimit(body?.userId);
    if (!limitCheck.allowed) {
      return NextResponse.json(
        {
          error: limitCheck.error,
          code: limitCheck.code,
          limitReached: limitCheck.code === 'NO_CREDITS',
        },
        { status: limitCheck.status }
      );
    }
    const {
      userId,
      spreadKey = 'between_us',
      question = '',
      selectedIndices = [],
      userName = 'подруга',
    } = body || {};

    const key: SpreadKey =
      spreadKey in SPREAD_TITLES ? spreadKey : 'between_us';
    const cardCount = key === 'daily_advice' ? 1 : 3;
    const cleanQuestion = String(question || '').trim();
    const indicesKey = Array.isArray(selectedIndices)
      ? selectedIndices.join('-')
      : '';

    const cards = pickCards(
      cardCount,
      `${userId || ''}:${key}:${cleanQuestion}:${indicesKey}:${Date.now()}`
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
              ? [
                  'Суть ситуации сейчас',
                  'Что скрыто или мешает',
                  'Главный совет карт',
                ]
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
      } catch (err) {
        // Продолжаем с переданными данными
      }
    }

    let synthesis = `${displayName}, в раскладе «${
      SPREAD_TITLES[key]
    }» ведущая карта — «${drawn[0].name}». ${drawn[0].loveHint}`;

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

        const cardsBlock = drawn
          .map(
            (c, i) =>
              `${i + 1}. Позиция «${c.position}» — карта «${c.name}» (${c.arcana}). Базовый смысл: ${c.meaning}.`
          )
          .join('\n');

        const isMultiCard = drawn.length > 1;

        const promptText = [
          'Ты LUNÉA — опытный, чуткий таролог с бережным психологическим подходом.',
          'Общайся на «ты», живым русским языком, без канцелярита и без фраз «как ИИ».',
          'Разделяй абзацы через \\n\\n.',
          '',
          `Имя: ${displayName}.`,
          astroText ? `Астро-профиль: ${astroText}.` : '',
          relContext ? `Контекст из памяти: ${relContext}.` : '',
          `Расклад: «${SPREAD_TITLES[key]}».`,
          `Вопрос пользователя: ${cleanQuestion || 'общий запрос на ясность прямо сейчас'}.`,
          '',
          'Выпавшие карты:',
          cardsBlock,
          '',
          'Верни СТРОГО валидный JSON с двумя полями:',
          `- card_interpretations: массив из ${drawn.length} подробных строк. Для КАЖДОЙ карты напиши 2–3 абзаца (6–8 предложений): раскрой символику карты, как она проявляется в делах, эмоциях и общении именно в этой позиции и в контексте вопроса.`,
          isMultiCard
            ? '- synthesis: подробная трактовка всех 3 карт В СВЯЗКЕ (3–4 абзаца, 8–12 предложений). Называй карты по именам, покажи как первая взаимодействует со второй и куда эта связка ведёт через третью, и дай практический ориентир.'
            : '- synthesis: практический фокус и совет на день (2 абзаца, 5–7 предложений), который дополняет разбор карты: на что опереться сегодня, чего лучше избегать и какой маленький шаг принесёт максимум пользы.',
        ]
          .filter(Boolean)
          .join('\n');

        const aiRes = await fetchGeminiWithFallback(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
            geminiKey
          )}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: promptText }] }],
              generationConfig: {
                temperature: 0.85,
                maxOutputTokens: 4096,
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

        if (!aiRes.ok) { console.error('TAROT_GEMINI_HTTP:', aiRes.status, await aiRes.text()); } else {
          const aiJson = await aiRes.json();
          const parts = Array.isArray(aiJson?.candidates?.[0]?.content?.parts)
            ? aiJson.candidates[0].content.parts
            : [];
          const rawText = parts
            .filter((p: any) => !p?.thought && typeof p?.text === 'string')
            .map((p: any) => p.text)
            .join('\n')
            .trim();

          const parsed = safeParseJson(rawText);
          if (parsed) {
            if (
              typeof parsed.synthesis === 'string' &&
              parsed.synthesis.trim()
            ) {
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
      } catch (err) {
        console.error('TAROT_GEMINI_ERR:', err instanceof Error ? err.message + ' | ' + err.stack : String(err));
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
      // Игнорируем в режиме без БД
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