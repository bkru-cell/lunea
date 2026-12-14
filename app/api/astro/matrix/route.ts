import { NextRequest, NextResponse } from 'next/server';
import { consumeReadingOrCheckLimit } from '@/lib/limits';
import { fetchGeminiWithFallback } from '@/lib/gemini';
import { getSupabaseAdminClient } from '@/lib/supabase';
import {
  ARCANA_NAMES,
  buildMatrixSummaryText,
  calculateDestinyMatrix,
  CalculatedMatrix,
} from '@/lib/matrix';

export const maxDuration = 60;

export interface MatrixSubItem {
  id: string;
  title: string;
  numbers: string;
  content: string;
}

export interface MatrixChapter {
  id: string;
  emoji: string;
  title: string;
  subtitle: string;
  items: MatrixSubItem[];
}

export interface DestinyMatrixResult {
  person_name: string;
  birth_date: string;
  short_summary: string;
  matrix: CalculatedMatrix;
  chapters: MatrixChapter[];
  created_at: string;
}

export async function GET(req: NextRequest) {
  const userId = req.nextUrl.searchParams.get('userId');
  if (!userId || userId === '00000000-0000-0000-0000-000000000001') {
    return NextResponse.json({ result: null }, { headers: { 'Cache-Control': 'no-store' } });
  }

  try {
    const supabase = getSupabaseAdminClient();
    const { data } = await supabase
      .from('user_memory')
      .select('astro_summary')
      .eq('user_id', userId)
      .maybeSingle();

    return NextResponse.json(
      { result: data?.astro_summary?._matrix_chart || null },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json({ result: null }, { headers: { 'Cache-Control': 'no-store' } });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { userId, isSelf = true, name = 'Ты', birthDate } = body || {};

    if (!birthDate) {
      return NextResponse.json({ error: 'Укажи дату рождения для расчёта Матрицы судьбы' }, { status: 400 });
    }

    const cleanName = String(name || 'Ты').trim();
    const cacheKey = `v1|${String(birthDate).trim()}`;
    const isRealUser = Boolean(userId) && userId !== '00000000-0000-0000-0000-000000000001';

    // 1. Проверка кэша
    if (isRealUser) {
      try {
        const supabase = getSupabaseAdminClient();
        const { data: mem } = await supabase
          .from('user_memory')
          .select('astro_summary')
          .eq('user_id', userId)
          .maybeSingle();

        const cached: DestinyMatrixResult | undefined = mem?.astro_summary?._matrix_cache?.[cacheKey];
        if (cached && Array.isArray(cached.chapters) && cached.chapters.length > 0) {
          return NextResponse.json({
            result: { ...cached, person_name: cleanName },
            cached: true,
          });
        }
      } catch {
        // продолжаем расчёт
      }
    }

    // 2. Списываем разбор только для нового расчёта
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

    // 3. Честный расчёт Матрицы
    const m = calculateDestinyMatrix(birthDate);
    const summaryLine = buildMatrixSummaryText(m);

    let result: DestinyMatrixResult = {
      person_name: cleanName,
      birth_date: birthDate,
      short_summary: `Матрица судьбы для ${cleanName}: главный талант — ${m.a} (${ARCANA_NAMES[m.a]}), зона комфорта — ${m.e} (${ARCANA_NAMES[m.e]}), кармический хвост — ${m.karmicTail.join('-')}.`,
      matrix: m,
      chapters: [
        {
          id: 'personality',
          emoji: '✨',
          title: 'Личность, таланты и ресурс',
          subtitle: '3 таланта, зона комфорта и точка силы',
          items: [
            {
              id: 'talents',
              title: 'Личные качества и 3 таланта',
              numbers: `${m.a} · ${m.b} · ${m.c}`,
              content: `Главный талант при рождении — ${m.a} (${ARCANA_NAMES[m.a]}), второй талант — ${m.b} (${ARCANA_NAMES[m.b]}), третий — ${m.c} (${ARCANA_NAMES[m.c]}).`,
            },
            {
              id: 'comfort',
              title: 'Точка душевного комфорта',
              numbers: `${m.e}`,
              content: `В центре матрицы стоит ${m.e} энергия (${ARCANA_NAMES[m.e]}) — именно через неё вы быстрее всего восстанавливаете внутренний ресурс.`,
            },
          ],
        },
      ],
      created_at: new Date().toISOString(),
    };

    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    if (geminiKey) {
      try {
        const promptText = [
          'Ты LUNÉA — чуткий, глубокий специалист по Матрице судьбы и психологии.',
          'КРИТИЧЕСКИ ВАЖНО:',
          '- Все числа Матрицы ниже уже точно рассчитаны. ЗАПРЕЩЕНО менять цифры или придумывать другие Арканы.',
          '- Пиши живо, тепло, конкретно и понятным языком (на «ты»), без канцелярита и без фраз «как ИИ».',
          '- В каждом подпункте кратко объясни, за что отвечает эта цифра, как она проявляется в плюсе, в минусе и дай практический совет (2–3 абзаца через \\n\\n).',
          '',
          `Имя: ${cleanName}.`,
          `РАССЧИТАННАЯ МАТРИЦА: ${summaryLine}.`,
          `Карта здоровья (итог): Физика ${m.chakraTotal.physics}, Энергия ${m.chakraTotal.energy}, Эмоции ${m.chakraTotal.emotions}.`,
          '',
          'Верни ТОЛЬКО валидный JSON:',
          '- short_summary: яркое резюме матрицы на 2–3 предложения.',
          '- chapters: массив РОВНО из 6 глав с указанными id и подпунктами:',
          `  1. id: "personality", emoji: "✨", title: "Личность, таланты и ресурс", subtitle: "Характер, зона комфорта, ресурс и программы" -> items:`,
          `     - id: "talents", title: "Личные качества и 3 таланта", numbers: "${m.a} · ${m.b} · ${m.c}" (разбери главный талант ${m.a}, к 20 годам ${m.b}, к 40 годам ${m.c}: плюсы и минусы)`,
          `     - id: "comfort", title: "Точка душевного комфорта", numbers: "${m.e}" (что даёт опору и покой)`,
          `     - id: "resource", title: "Что открывает блага и ресурс", numbers: "${m.a} · ${m.e} · ${m.c}" (главные источники энергии и удачи)`,
          `     - id: "programs", title: "Ключевые программы матрицы", numbers: "${m.a}-${m.b}-${m.e}" (повторяющиеся сочетания энергий)`,
          `  2. id: "money", emoji: "💼", title: "Деньги, карьера и самореализация", subtitle: "Денежный канал, дело для души и рост дохода" -> items:`,
          `     - id: "money_channel", title: "Деньги в Матрице", numbers: "${m.c2}-${m.balance}-${m.money}" (что открывает и что перекрывает финансовый поток)`,
          `     - id: "soul_work", title: "Кем работать для Души и самореализация", numbers: "${m.money} · ${m.c}" (подходящие сферы и формат работы)`,
          `     - id: "money_40", title: "Как меняются деньги и доход после 40 лет", numbers: "${m.c} · ${m.purposes.social}"`,
          `  3. id: "relations", emoji: "💕", title: "Отношения и семья", subtitle: "Любовный канал и детско-родительские сценарии" -> items:`,
          `     - id: "love_channel", title: "Отношения в Матрице", numbers: "${m.d2}-${m.love}-${m.balance}" (подходящий партнёр, вход в отношения и риски)`,
          `     - id: "parents_kids", title: "Детско-родительская карма", numbers: "${m.a}-${m.a1}-${m.a2}" (чему учат родители и дети)`,
          `  4. id: "karma", emoji: "🌀", title: "Карма и род", subtitle: "Кармический хвост, уроки 40 лет и родовые задачи" -> items:`,
          `     - id: "karmic_tail", title: "Кармический хвост и задачи прошлых воплощений", numbers: "${m.karmicTail.join('-')}"`,
          `     - id: "spiritual_karma", title: "Духовная карма и задача 40 лет", numbers: "${m.c} · ${m.purposes.spiritual}"`,
          `     - id: "ancestral", title: "Родовые задачи до 7 колена", numbers: "М: ${m.f}/${m.h} · Ж: ${m.g}/${m.i}"`,
          `  5. id: "purpose", emoji: "🧭", title: "Предназначение и прогноз по годам", subtitle: "Личное, социальное, духовное и энергии лет" -> items:`,
          `     - id: "purposes", title: "Предназначение", numbers: "${m.purposes.personal} · ${m.purposes.social} · ${m.purposes.spiritual} · ${m.purposes.planetary}"`,
          `     - id: "years", title: "Разбор по годам", numbers: "${m.yearlyEnergies.map((y) => `${y.age}л: ${y.energy}`).join(' · ')}"`,
          `  6. id: "health", emoji: "🌿", title: "Карта здоровья", subtitle: "Энергетика чакр и бережная профилактика" -> items:`,
          `     - id: "health_risks", title: "Предрасположенность и психосоматика", numbers: "Итог: ${m.chakraTotal.physics}/${m.chakraTotal.energy}/${m.chakraTotal.emotions}" (бережно, без медицинских диагнозов — на какие эмоции и зоны тела обращать внимание)`,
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
                    short_summary: { type: 'STRING' },
                    chapters: {
                      type: 'ARRAY',
                      items: {
                        type: 'OBJECT',
                        properties: {
                          id: { type: 'STRING' },
                          emoji: { type: 'STRING' },
                          title: { type: 'STRING' },
                          subtitle: { type: 'STRING' },
                          items: {
                            type: 'ARRAY',
                            items: {
                              type: 'OBJECT',
                              properties: {
                                id: { type: 'STRING' },
                                title: { type: 'STRING' },
                                numbers: { type: 'STRING' },
                                content: { type: 'STRING' },
                              },
                              required: ['id', 'title', 'numbers', 'content'],
                            },
                          },
                        },
                        required: ['id', 'emoji', 'title', 'subtitle', 'items'],
                      },
                    },
                  },
                  required: ['short_summary', 'chapters'],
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
            if (Array.isArray(parsed.chapters) && parsed.chapters.length > 0) {
              result = {
                person_name: cleanName,
                birth_date: birthDate,
                short_summary: parsed.short_summary || result.short_summary,
                matrix: m,
                chapters: parsed.chapters,
                created_at: new Date().toISOString(),
              };
            }
          }
        }
      } catch {
        // оставляем базовый результат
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
          mem?.astro_summary && typeof mem.astro_summary === 'object' ? mem.astro_summary : {};
        const prevCache =
          prevAstro._matrix_cache && typeof prevAstro._matrix_cache === 'object'
            ? prevAstro._matrix_cache
            : {};

        await supabase.from('user_memory').upsert({
          user_id: userId,
          astro_summary: {
            ...prevAstro,
            ...(isSelf
              ? {
                  _matrix_chart: result,
                  _matrix_summary: summaryLine,
                }
              : {}),
            _matrix_cache: {
              ...prevCache,
              [cacheKey]: result,
            },
          },
          facts: mem?.facts || [],
          recent_tarot: mem?.recent_tarot || [],
          mood_history: mem?.mood_history || [],
          relationships_context: mem?.relationships_context || [],
          updated_at: new Date().toISOString(),
        });
      } catch {
        // не ломаем ответ
      }
    }

    return NextResponse.json({ result });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Matrix error' },
      { status: 500 }
    );
  }
}