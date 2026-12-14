import { fetchGeminiWithFallback } from '@/lib/gemini';
export const maxDuration = 60;

import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      cardName = '',
      arcana = '',
      baseMeaning = '',
      baseLoveHint = '',
      baseAdvice = '',
      mood = '',
      astroSign = '',
      userName = 'подруга',
    } = body || {};

    let deepMeaning = baseMeaning;
    let loveHint = baseLoveHint;
    let dailyAdvice = baseAdvice;

    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    if (geminiKey && cardName) {
      try {
        const promptText = [
          'Ты LUNÉA — глубокий, чуткий таролог с бережным психологическим подходом.',
          'Напиши подробный, красочный и живой разбор Карты дня на русском языке, на «ты», без канцелярита, без фраз «как ИИ» и без пугающего фатализма.',
          'Разделяй длинный текст на абзацы через двойной перенос строки (\\n\\n), чтобы его было приятно читать с телефона.',
          '',
          `Имя: ${userName}.`,
          `Выпавшая карта дня: «${cardName}» (${arcana}).`,
          baseMeaning ? `Базовый смысл карты: ${baseMeaning}` : '',
          astroSign ? `Астро-фон дня: ${astroSign}.` : '',
          mood
            ? `Текущее настроение: ${{
                calm: 'Спокойно',
                anxious: 'Тревожно',
                inspired: 'Вдохновенно',
                tired: 'Устала',
                uncertain: 'В раздумьях',
                romantic: 'Влюблённо и романтично',
              }[String(mood)] || mood}.`
            : '',
          '',
          'Верни ТОЛЬКО валидный JSON:',
          '- deep_meaning: подробный разбор энергии карты на 2–3 абзаца (6–9 предложений) — раскрой символику карты простым языком, как она проявится в событиях, работе, делах и внутреннем состоянии сегодня, и на какие знаки стоит обратить внимание.',
          '- love_hint: подробный разбор темы отношений и общения на 1–2 абзаца (3–5 предложений) — как эта карта влияет на диалоги, близость, переписки и границы сегодня.',
          '- daily_advice: конкретный, тёплый практический совет на день (2–3 предложения) — что лучше сделать сегодня, а чего избегать.',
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
                maxOutputTokens: 3072,
                responseMimeType: 'application/json',
                responseSchema: {
                  type: 'OBJECT',
                  properties: {
                    deep_meaning: { type: 'STRING' },
                    love_hint: { type: 'STRING' },
                    daily_advice: { type: 'STRING' },
                  },
                  required: ['deep_meaning', 'love_hint', 'daily_advice'],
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
            if (
              typeof parsed.deep_meaning === 'string' &&
              parsed.deep_meaning.trim()
            ) {
              deepMeaning = parsed.deep_meaning.trim();
            }
            if (
              typeof parsed.love_hint === 'string' &&
              parsed.love_hint.trim()
            ) {
              loveHint = parsed.love_hint.trim();
            }
            if (
              typeof parsed.daily_advice === 'string' &&
              parsed.daily_advice.trim()
            ) {
              dailyAdvice = parsed.daily_advice.trim();
            }
          }
        }
      } catch {
        // Оставляем базовое описание при сбое сети
      }
    }

    return NextResponse.json({
      deep_meaning: deepMeaning,
      love_hint: loveHint,
      daily_advice: dailyAdvice,
    });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Card detail error' },
      { status: 500 }
    );
  }
}