import { consumeReadingOrCheckLimit } from '@/lib/limits';
import { fetchGeminiWithFallback } from '@/lib/gemini';
import { calculateAstroChart, NatalWheelData } from '@/lib/astro';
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
  wheel?: NatalWheelData;
  created_at: string;
}

function buildCacheKey(birthDate: string, birthTime: string, birthCity: string): string {
  return `v2|${birthDate.trim()}|${birthTime.trim()}|${birthCity.trim().toLowerCase()}`;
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
    const cacheKey = buildCacheKey(birthDate, cleanTime, cleanCity);

    const isRealUser =
      Boolean(userId) && userId !== '00000000-0000-0000-0000-000000000001';

    // 1. Проверяем кэш по тем же дате/времени/городу (карта неизменна, разбор не списывается)
    if (isRealUser) {
      try {
        const supabase = getSupabaseAdminClient();
        const { data: mem } = await supabase
          .from('user_memory')
          .select('astro_summary')
          .eq('user_id', userId)
          .maybeSingle();

        const cachedMap = mem?.astro_summary?._natal_cache;
        const cachedChart: NatalChartResult | undefined = cachedMap?.[cacheKey];
        if (cachedChart && Array.isArray(cachedChart.sections) && cachedChart.sections.length > 0) {
          return NextResponse.json({
            chart: { ...cachedChart, person_name: cleanName },
            cached: true,
          });
        }
      } catch {
        // продолжаем расчёт
      }
    }

    // 2. Списываем лимит только для нового расчёта
    const limitCheck = await consumeReadingOrCheckLimit(userId);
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

    // 3. Точный астрономический расчёт планет и Асцендента
    const calc = await calculateAstroChart(birthDate, cleanTime, cleanCity);

    let chart: NatalChartResult = {
      person_name: cleanName,
      birth_date: birthDate,
      birth_time: cleanTime || undefined,
      birth_city: cleanCity || undefined,
      sun_sign: calc.sun,
      moon_sign: calc.moon,
      ascendant_sign: calc.ascendant,
      short_summary: `Натальная карта для ${cleanName}: Солнце в знаке ${calc.sun}, Луна в знаке ${calc.moon}${calc.hasExactTime ? `, Асцендент в знаке ${calc.ascendant}` : ''}.`,
      sections: [
        {
          id: 'big_three',
          emoji: '☀️',
          title: 'Большая тройка: Солнце, Луна и Асцендент',
          subtitle: 'Ядро личности, эмоции и первое впечатление',
          content: `Солнце в знаке ${calc.sun} задаёт твой главный внутренний вектор, а Луна в знаке ${calc.moon} отвечает за эмоциональную безопасность и глубинные реакции.`,
        },
        {
          id: 'love',
          emoji: '💕',
          title: 'Любовь, Венера и отношения',
          subtitle: 'Стиль привязанности и подходящий партнёр',
          content: `Твоя Венера находится в знаке ${calc.venus} — именно она задаёт твой вкус, притяжение и то, как ты проявляешь чувства в близости.`,
        },
        {
          id: 'career',
          emoji: '💼',
          title: 'Карьера, деньги и призвание',
          subtitle: 'Финансовый поток и сфера реализации',
          content:
            'Деньги и рост приходят быстрее всего там, где ты можешь влиять на результат и видеть реальный смысл своей работы.',
        },
        {
          id: 'karma',
          emoji: '🌀',
          title: 'Кармический хвост и узлы (Раху / Кету)',
          subtitle: 'Главные уроки и повторяющиеся сценарии',
          content: `Твой Южный узел (Кету) в знаке ${calc.ketu}, а Северный узел (Раху) в знаке ${calc.rahu} — это главная ось твоего жизненного роста.`,
        },
      ],
      wheel: calc.wheel,
      created_at: new Date().toISOString(),
    };

    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    if (geminiKey) {
      try {
        const promptText = [
          'Ты LUNÉA — талантливый, глубокий астролог-психолог. Составь богатую, точную, подробную натальную карту на русском языке.',
          'КРИТИЧЕСКИ ВАЖНО:',
          '- Все положения планет ниже уже рассчитаны по точным эфемеридам. ЗАПРЕЩЕНО менять знаки планет или придумывать другие.',
          '- Пиши живо, образно, тепло и конкретно, без сухих шаблонов и фраз «как ИИ».',
          '- Объясняй простым языком каждый астрологический термин (Асцендент, Венера, Марс, Меркурий, Раху, Кету).',
          '- Внутри каждого раздела делай 3–4 отдельных абзаца через двойной перенос строки (\\n\\n).',
          '',
          `Имя: ${cleanName}.`,
          `Дата рождения: ${birthDate}. Время: ${cleanTime || 'не указано'}. Город: ${cleanCity || 'не указан'}.`,
          'ТОЧНЫЕ РАССЧИТАННЫЕ ПОЛОЖЕНИЯ ПЛАНЕТ:',
          `- Солнце: ${calc.sun}`,
          `- Луна: ${calc.moon}`,
          `- Асцендент: ${calc.ascendant}`,
          `- Венера: ${calc.venus}`,
          `- Марс: ${calc.mars}`,
          `- Меркурий: ${calc.mercury}`,
          `- Северный узел (Раху): ${calc.rahu}`,
          `- Южный узел (Кету / кармический хвост): ${calc.ketu}`,
          '',
          'Верни ТОЛЬКО валидный JSON:',
          `- sun_sign: строго "${calc.sun}"`,
          `- moon_sign: строго "${calc.moon}"`,
          `- ascendant_sign: строго "${calc.ascendant}"`,
          '- short_summary: яркое, образное резюме личности на 3–4 предложения с опорой на рассчитанные знаки.',
          '- sections: массив РОВНО из 7 насыщенных разделов (в каждом content 3–4 абзаца):',
          `  1. id: "big_three", emoji: "☀️", title: "Большая тройка: Солнце, Луна и Асцендент", subtitle: "Ядро личности, эмоции и первое впечатление" — разбери связку Солнце в ${calc.sun}, Луна в ${calc.moon}, Асцендент: ${calc.ascendant}.`,
          `  2. id: "love", emoji: "💕", title: "Любовь, Венера и отношения", subtitle: "Стиль привязанности, типаж партнёра и язык любви" — разбери Венеру в ${calc.venus} и Луну в ${calc.moon}.`,
          `  3. id: "career", emoji: "💼", title: "Карьера, деньги и призвание", subtitle: "Финансовый поток, таланты и лучшая сфера реализации" — опирайся на Солнце в ${calc.sun}, Меркурий в ${calc.mercury} и Марс в ${calc.mars}.`,
          `  4. id: "karma", emoji: "🌀", title: "Кармический хвост и узлы (Раху / Кету)", subtitle: "Главные уроки души, повторяющиеся сценарии и точка роста" — разбери Кету в ${calc.ketu} (привычный багаж) и Раху в ${calc.rahu} (вектор роста).`,
          `  5. id: "mars", emoji: "🔥", title: "Марс, энергия и характер", subtitle: "Как действует, проявляет злость и отстаивает границы" — разбери Марс в ${calc.mars}.`,
          `  6. id: "mercury", emoji: "🗣️", title: "Меркурий, мышление и общение", subtitle: "Как принимает решения, учится и ведёт диалог" — разбери Меркурий в ${calc.mercury}.`,
          '  7. id: "shadow", emoji: "🌙", title: "Теневые стороны и скрытый ресурс", subtitle: "Что тормозит и в чём главная внутренняя сила" — разбери внутренние саботажники и скрытый ресурс карты.',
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
                temperature: 0.65,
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
                // Жёстко берём знаки из эфемерид, чтобы ИИ не мог их исказить
                sun_sign: calc.sun,
                moon_sign: calc.moon,
                ascendant_sign: calc.ascendant,
                short_summary: parsed.short_summary || chart.short_summary,
                sections: parsed.sections,
                wheel: calc.wheel,
                wheel: calc.wheel,
      created_at: new Date().toISOString(),
              };
            }
          }
        }
      } catch {
        // Оставляем базовую карту при сбое сети
      }
    }

    if (isRealUser) {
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

        const prevCache =
          prevAstro._natal_cache && typeof prevAstro._natal_cache === 'object'
            ? prevAstro._natal_cache
            : {};

        const updatedAstroSummary = {
          ...prevAstro,
          ...(isSelf
            ? {
                sun: chart.sun_sign,
                moon: chart.moon_sign,
                ascendant: chart.ascendant_sign,
                summary_text: chart.short_summary,
                _natal_chart: chart,
              }
            : {}),
          _natal_cache: {
            ...prevCache,
            [cacheKey]: chart,
          },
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