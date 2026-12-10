import { consumeReadingOrCheckLimit } from '@/lib/limits';
import { fetchGeminiWithFallback } from '@/lib/gemini';
export const maxDuration = 60;

import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';

export interface NatalSection {
  id: string;
  emoji: string;
  title: string;
  subtitle: string;
  content: string;
}

export interface NatalChartResult {
  person_name: string;
  birth_date: string;
  birth_time?: string;
  birth_city?: string;
  sun_sign: string;
  moon_sign: string;
  ascendant_sign: string;
  short_summary: string;
  sections: NatalSection[];
  created_at: string;
}

function getSunSign(dateStr: string): string {
  const [, mStr, dStr] = (dateStr || '').split('-');
  const m = Number(mStr);
  const d = Number(dStr);
  if ((m === 3 && d >= 21) || (m === 4 && d <= 19)) return 'Овен';
  if ((m === 4 && d >= 20) || (m === 5 && d <= 20)) return 'Телец';
  if ((m === 5 && d >= 21) || (m === 6 && d <= 20)) return 'Близнецы';
  if ((m === 6 && d >= 21) || (m === 7 && d <= 22)) return 'Рак';
  if ((m === 7 && d >= 23) || (m === 8 && d <= 22)) return 'Лев';
  if ((m === 8 && d >= 23) || (m === 9 && d <= 22)) return 'Дева';
  if ((m === 9 && d >= 23) || (m === 10 && d <= 22)) return 'Весы';
  if ((m === 10 && d >= 23) || (m === 11 && d <= 21)) return 'Скорпион';
  if ((m === 11 && d >= 22) || (m === 12 && d <= 21)) return 'Стрелец';
  if ((m === 12 && d >= 22) || (m === 1 && d <= 19)) return 'Козерог';
  if ((m === 1 && d >= 20) || (m === 2 && d <= 18)) return 'Водолей';
  return 'Рыбы';
}

export async function GET(req: NextRequest) {
  const userId = req.nextUrl.searchParams.get('userId');
  if (!userId || userId === '00000000-0000-0000-0000-000000000001') {
    return NextResponse.json(
      { chart: null },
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

    const savedChart = data?.astro_summary?._natal_chart || null;
    return NextResponse.json(
      { chart: savedChart },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json(
      { chart: null },
      { headers: { 'Cache-Control': 'no-store' } }
    );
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
      isSelf = true,
      name = 'Ты',
      birthDate,
      birthTime = '',
      birthCity = '',
    } = body || {};

    if (!birthDate) {
      return NextResponse.json(
        { error: 'Укажи дату рождения для расчёта натальной карты' },
        { status: 400 }
      );
    }

    const cleanName = String(name || 'Ты').trim();
    const cleanTime = String(birthTime || '').trim();
    const cleanCity = String(birthCity || '').trim();
    const sunSign = getSunSign(birthDate);

    let chart: NatalChartResult = {
      person_name: cleanName,
      birth_date: birthDate,
      birth_time: cleanTime || undefined,
      birth_city: cleanCity || undefined,
      sun_sign: sunSign,
      moon_sign: 'Уточняется по карте',
      ascendant_sign: cleanTime ? 'Уточняется по времени' : 'Нужно время рождения',
      short_summary: `Натальная карта для ${cleanName} (${sunSign}): сильная природная интуиция, стремление к внутренней опоре и глубокому контакту с собой.`,
      sections: [
        {
          id: 'big_three',
          emoji: '☀️',
          title: 'Большая тройка: Солнце, Луна и Асцендент',
          subtitle: 'Ядро личности, эмоции и первое впечатление',
          content: `Солнце в знаке ${sunSign} задаёт твой главный внутренний вектор и способ проявляться в мире. Чтобы ещё точнее раскрыть Асцендент и сетку домов, полезно указать точное время и город рождения.`,
        },
        {
          id: 'love',
          emoji: '💕',
          title: 'Любовь, Венера и отношения',
          subtitle: 'Стиль привязанности и подходящий партнёр',
          content:
            'В отношениях для тебя критически важны эмоциональная честность, ощущение безопасности и совпадение ритмов. Тебя отталкивает холодность и недосказанность, а раскрываешься ты рядом с теми, кто держит слово.',
        },
        {
          id: 'career',
          emoji: '💼',
          title: 'Карьера, деньги и призвание',
          subtitle: 'Финансовый поток и сфера реализации',
          content:
            'Деньги и рост приходят быстрее всего там, где ты можешь влиять на результат и видеть реальный смысл своей работы, а не просто выполнять чужие инструкции на автомате.',
        },
        {
          id: 'karma',
          emoji: '🌀',
          title: 'Кармический хвост и узлы (Раху / Кету)',
          subtitle: 'Главные уроки и повторяющиеся сценарии',
          content:
            'Твоя главная точка роста — учиться доверять собственным границам и не спасать тех, кто не просит о помощи. Как только ты выбираешь себя без чувства вины, внешние обстоятельства начинают складываться мягче.',
        },
      ],
      created_at: new Date().toISOString(),
    };

    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    if (geminiKey) {
      try {
        const promptText = [
          'Ты LUNÉA — талантливый, глубокий астролог-психолог. Твоя задача — составить по-настоящему богатую, красочную, подробную натальную карту на русском языке, от которой у читателя будет ощущение «ого, это точно про меня!».',
          'ПРАВИЛА СТИЛЯ:',
          '- Пиши живо, образно, тепло и конкретно, без сухих шаблонов, без канцелярита и без фраз «как ИИ».',
          '- Обязательно объясняй простым человеческим языком каждый астрологический термин (что такое Асцендент, Венера, Марс, Меркурий, Раху, Кету, кармический хвост), потому что многие читатели слышат эти слова впервые.',
          '- Разделяй текст внутри каждого раздела на 3–4 отдельных абзаца через двойной перенос строки (\\n\\n), чтобы его было легко и приятно читать с экрана телефона.',
          '- Давай конкретные жизненные проявления (как это выглядит в быту, в переписке, в работе, в стрессе) и практический совет в конце каждого блока.',
          '',
          `Имя: ${cleanName}.`,
          `Дата рождения: ${birthDate} (Солнце: ${sunSign}).`,
          `Время рождения: ${cleanTime || 'не указано (для Асцендента мягко поясни, что без точного времени он ориентировочный)'}.`,
          `Город рождения: ${cleanCity || 'не указан'}.`,
          '',
          'Верни ТОЛЬКО валидный JSON со следующими полями:',
          `- sun_sign: знак Солнца (например, «${sunSign}»).`,
          '- moon_sign: знак Луны по дате рождения (например, «Скорпион» или «Весы»).',
          '- ascendant_sign: знак Асцендента (если время указано — назови знак; если не указано — напиши «Нужно время рождения»).',
          '- short_summary: яркое, образное резюме личности на 3–4 предложения.',
          '- sections: массив РОВНО из 7 насыщенных разделов. В КАЖДОМ поле content должно быть 3–4 полноценных абзаца (примерно 9–13 предложений):',
          '  1. id: "big_three", emoji: "☀️", title: "Большая тройка: Солнце, Луна и Асцендент", subtitle: "Ядро личности, эмоции и первое впечатление" — сначала просто объясни разницу между Солнцем (кто ты внутри), Луной (что нужно для спокойствия и как ты переживаешь эмоции) и Асцендентом (какую «маску» и первое впечатление видят люди), затем подробно разбери их связку в этой карте.',
          '  2. id: "love", emoji: "💕", title: "Любовь, Венера и отношения", subtitle: "Стиль привязанности, типаж партнёра и язык любви" — объясни, что Венера отвечает за вкус, притяжение и то, как человек любит; опиши, какие люди его цепляют, чего он боится в близости, как ведёт себя, когда влюблён, и какой партнёр подходит лучше всего.',
          '  3. id: "career", emoji: "💼", title: "Карьера, деньги и призвание", subtitle: "Финансовый поток, таланты и лучшая сфера реализации" — распиши сильные профессиональные качества, подходящие сферы, как к человеку приходят деньги (через личный бренд, систему, креатив, людей), что перекрывает финансовый поток и где главный масштаб.',
          '  4. id: "karma", emoji: "🌀", title: "Кармический хвост и узлы (Раху / Кету)", subtitle: "Главные уроки души, повторяющиеся сценарии и точка роста" — ОБЯЗАТЕЛЬНО начни с понятного объяснения: что Кету (Южный узел / «кармический хвост») — это привычный багаж, сценарии и грабли, в которые легко скатиться на автомате, а Раху (Северный узел) — это непривычный, но самый перспективный вектор роста в этой жизни. Затем подробно разбери оба узла и главные жизненные уроки этого человека.',
          '  5. id: "mars", emoji: "🔥", title: "Марс, энергия и характер", subtitle: "Как действует, проявляет злость и отстаивает границы" — объясни, что Марс — это внутренний двигатель, либидо и способ защищать себя; опиши, как человек стартует дела, что его выводит из себя, как он ведёт себя в конфликте и где ему брать энергию при выгорании.',
          '  6. id: "mercury", emoji: "🗣️", title: "Меркурий, мышление и общение", subtitle: "Как принимает решения, учится и ведёт диалог" — объясни, что Меркурий отвечает за ум, речь и стиль переписки; опиши, как человек обрабатывает информацию, в чём его суперсила в переговорах и общении, и какие недопонимания у него чаще всего случаются.',
          '  7. id: "shadow", emoji: "🌙", title: "Теневые стороны и скрытый ресурс", subtitle: "Что тормозит и в чём главная внутренняя сила" — честно, но бережно разбери главные внутренние саботажники (тревоги, перфекционизм, зависимость от оценки и т.д.), а затем покажи скрытый талант и конкретный ключ, как превратить слабость в суперсилу.',
        ].join('\n');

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
                maxOutputTokens: 8192,
                responseMimeType: 'application/json',
                responseSchema: {
                  type: 'OBJECT',
                  properties: {
                    sun_sign: { type: 'STRING' },
                    moon_sign: { type: 'STRING' },
                    ascendant_sign: { type: 'STRING' },
                    short_summary: { type: 'STRING' },
                    sections: {
                      type: 'ARRAY',
                      items: {
                        type: 'OBJECT',
                        properties: {
                          id: { type: 'STRING' },
                          emoji: { type: 'STRING' },
                          title: { type: 'STRING' },
                          subtitle: { type: 'STRING' },
                          content: { type: 'STRING' },
                        },
                        required: ['id', 'emoji', 'title', 'subtitle', 'content'],
                      },
                    },
                  },
                  required: [
                    'sun_sign',
                    'moon_sign',
                    'ascendant_sign',
                    'short_summary',
                    'sections',
                  ],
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
            if (Array.isArray(parsed.sections) && parsed.sections.length > 0) {
              chart = {
                person_name: cleanName,
                birth_date: birthDate,
                birth_time: cleanTime || undefined,
                birth_city: cleanCity || undefined,
                sun_sign: parsed.sun_sign || sunSign,
                moon_sign: parsed.moon_sign || 'Уточняется',
                ascendant_sign: parsed.ascendant_sign || 'Нужно время рождения',
                short_summary: parsed.short_summary || chart.short_summary,
                sections: parsed.sections,
                created_at: new Date().toISOString(),
              };
            }
          }
        }
      } catch {
        // Оставляем базовую карту при сбое сети
      }
    }

    const isRealUser =
      Boolean(userId) && userId !== '00000000-0000-0000-0000-000000000001';

    if (isSelf && isRealUser) {
      try {
        const supabase = getSupabaseAdminClient();
        const { data: mem } = await supabase
          .from('user_memory')
          .select('*')
          .eq('user_id', userId)
          .maybeSingle();

        const prevAstro =
          mem?.astro_summary && typeof mem.astro_summary === 'object'
            ? mem.astro_summary
            : {};

        const updatedAstroSummary = {
          ...prevAstro,
          sun: chart.sun_sign,
          moon: chart.moon_sign,
          ascendant: chart.ascendant_sign,
          summary_text: chart.short_summary,
          _natal_chart: chart,
        };

        await supabase.from('user_memory').upsert({
          user_id: userId,
          astro_summary: updatedAstroSummary,
          facts: mem?.facts || [],
          recent_tarot: mem?.recent_tarot || [],
          mood_history: mem?.mood_history || [],
          relationships_context: mem?.relationships_context || [],
          updated_at: new Date().toISOString(),
        });
      } catch {
        // Не ломаем ответ, если БД временно недоступна
      }
    }

    return NextResponse.json({ chart });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Natal chart error' },
      { status: 500 }
    );
  }
}