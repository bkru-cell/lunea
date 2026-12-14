import { NextRequest, NextResponse } from 'next/server';
import { consumeReadingOrCheckLimit } from '@/lib/limits';
import { fetchGeminiWithFallback } from '@/lib/gemini';
import { getSupabaseAdminClient } from '@/lib/supabase';
import {
  ARCANA_NAMES,
  buildCompatibilityMatrixSummaryText,
  buildMatrixSummaryText,
  calculateCompatibilityMatrix,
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
  is_pair?: boolean;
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
    const {
      userId,
      mode = 'self', // 'self' | 'other' | 'pair'
      isSelf = true,
      name = 'Ты',
      birthDate,
      partnerName = 'Партнёр',
      partnerBirthDate,
    } = body || {};

    const isPair = mode === 'pair';
    const effectiveIsSelf = !isPair && (mode === 'self' || isSelf);

    if (!birthDate) {
      return NextResponse.json({ error: 'Укажи дату рождения' }, { status: 400 });
    }
    if (isPair && !partnerBirthDate) {
      return NextResponse.json({ error: 'Укажи дату рождения партнёра' }, { status: 400 });
    }

    const cleanName = String(name || 'Ты').trim();
    const cleanPartnerName = String(partnerName || 'Партнёр').trim();
    const displayName = isPair ? `${cleanName} + ${cleanPartnerName}` : cleanName;

    const cacheKey = isPair
      ? `pair|v1|${String(birthDate).trim()}|${String(partnerBirthDate).trim()}`
      : `v1|${String(birthDate).trim()}`;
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
            result: { ...cached, person_name: displayName },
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
    const m = isPair
      ? calculateCompatibilityMatrix(birthDate, partnerBirthDate)
      : calculateDestinyMatrix(birthDate);

    const summaryLine = isPair
      ? buildCompatibilityMatrixSummaryText(m, cleanName, cleanPartnerName)
      : buildMatrixSummaryText(m);

    let result: DestinyMatrixResult = {
      person_name: displayName,
      birth_date: isPair ? `${birthDate} + ${partnerBirthDate}` : birthDate,
      is_pair: isPair,
      short_summary: isPair
        ? `Матрица совместимости ${displayName}: главная энергия встречи — ${m.a} (${ARCANA_NAMES[m.a]}), зона комфорта пары — ${m.e} (${ARCANA_NAMES[m.e]}), кармический урок — ${m.karmicTail.join('-')}.`
        : `Матрица судьбы для ${cleanName}: главный талант — ${m.a} (${ARCANA_NAMES[m.a]}), зона комфорта — ${m.e} (${ARCANA_NAMES[m.e]}), кармический хвост — ${m.karmicTail.join('-')}.`,
      matrix: m,
      chapters: [],
      created_at: new Date().toISOString(),
    };

    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    if (geminiKey) {
      try {
        const promptText = isPair
          ? [
              'Ты LUNÉA — чуткий, глубокий специалист по Матрице совместимости и психологии отношений.',
              'КРИТИЧЕСКИ ВАЖНО:',
              '- Все числа Матрицы совместимости ниже уже точно рассчитаны. ЗАПРЕЩЕНО менять цифры или придумывать другие Арканы.',
              '- Пиши живо, тепло, конкретно и без канцелярита (на «ты»).',
              '- В каждом подпункте кратко объясни, что значат эти цифры для пары, как это проявляется в плюсе и минусе и дай практический совет (2–3 абзаца через \\n\\n).',
              '',
              `РАССЧИТАННАЯ МАТРИЦА ПАРЫ: ${summaryLine}.`,
              '',
              'Верни ТОЛЬКО валидный JSON:',
              '- short_summary: яркое резюме союза на 2–3 предложения.',
              '- chapters: массив РОВНО из 6 глав:',
              `  1. id: "meeting", emoji: "✨", title: "Смысл встречи и задачи пары", subtitle: "Для чего встретились, цели внутри союза и в социуме" -> items:`,
              `     - id: "why_met", title: "Для чего вы встретились", numbers: "${m.a} · ${m.b}"`,
              `     - id: "pair_tasks", title: "Задачи и цели внутри пары", numbers: "${m.e} · ${m.purposes.personal}"`,
              `     - id: "social_purpose", title: "Задача и предназначение пары для социума", numbers: "${m.purposes.social} · ${m.purposes.spiritual}"`,
              `  2. id: "resources", emoji: "🔋", title: "Ресурсы и наполнение", subtitle: "Точка силы пары, духовная близость и быт" -> items:`,
              `     - id: "pair_resources", title: "Ресурсы пары и от чего наполняется союз", numbers: "${m.e} · ${m.a} · ${m.c}"`,
              `     - id: "spiritual_life", title: "Духовная близость, цели, планы и быт пары", numbers: "${m.b} · ${m.purposes.sky} · ${m.purposes.earth}"`,
              `  3. id: "roles", emoji: "💃", title: "Роли мужчины и женщины", subtitle: "Как ведёт себя каждый и что важно проработать" -> items:`,
              `     - id: "man_role", title: "Как ведёт себя мужчина и что ему важно проработать", numbers: "${m.f} · ${m.h} · ${m.purposes.maleLine}"`,
              `     - id: "woman_role", title: "Как ведёт себя женщина и что ей важно проработать", numbers: "${m.g} · ${m.i} · ${m.purposes.femaleLine}"`,
              `  4. id: "love_money", emoji: "💕", title: "Отношения и деньги в паре", subtitle: "Любовный и финансовый каналы союза" -> items:`,
              `     - id: "pair_relations", title: "Отношения в паре", numbers: "${m.d2}-${m.love}-${m.balance}"`,
              `     - id: "pair_money", title: "Деньги в паре", numbers: "${m.c2}-${m.balance}-${m.money}"`,
              `  5. id: "karma", emoji: "🌀", title: "Карма и сложности союза", subtitle: "Кармические уроки, риски и точка расставания" -> items:`,
              `     - id: "pair_problems", title: "Задачи, проблемы и сложности в паре", numbers: "${m.d} · ${m.c}"`,
              `     - id: "pair_karma", title: "Кармические уроки и негативная карма", numbers: "${m.karmicTail.join('-')}"`,
              `     - id: "breakup_reason", title: "Возможная причина расставания на уровне души", numbers: "${m.d2}-${m.d1}-${m.d}"`,
              `  6. id: "family", emoji: "👨‍👩‍👧", title: "Семья и дети", subtitle: "Партнёры как родители и уроки от детей" -> items:`,
              `     - id: "as_parents", title: "Партнёры как родители", numbers: "${m.a}-${m.a1}-${m.a2}"`,
              `     - id: "kids_lesson", title: "Чему дети придут научить эту пару", numbers: "${m.b}-${m.b1}-${m.b2}"`,
            ].join('\n')
          : [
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
              `     - id: "talents", title: "Личные качества и 3 таланта", numbers: "${m.a} · ${m.b} · ${m.c}"`,
              `     - id: "comfort", title: "Точка душевного комфорта", numbers: "${m.e}"`,
              `     - id: "resource", title: "Что открывает блага и ресурс", numbers: "${m.a} · ${m.e} · ${m.c}"`,
              `     - id: "programs", title: "Ключевые программы матрицы", numbers: "${m.a}-${m.b}-${m.e}"`,
              `  2. id: "money", emoji: "💼", title: "Деньги, карьера и самореализация", subtitle: "Денежный канал, дело для души и рост дохода" -> items:`,
              `     - id: "money_channel", title: "Деньги в Матрице", numbers: "${m.c2}-${m.balance}-${m.money}"`,
              `     - id: "soul_work", title: "Кем работать для Души и самореализация", numbers: "${m.money} · ${m.c}"`,
              `     - id: "money_40", title: "Как меняются деньги и доход после 40 лет", numbers: "${m.c} · ${m.purposes.social}"`,
              `  3. id: "relations", emoji: "💕", title: "Отношения и семья", subtitle: "Любовный канал и детско-родительские сценарии" -> items:`,
              `     - id: "love_channel", title: "Отношения в Матрице", numbers: "${m.d2}-${m.love}-${m.balance}"`,
              `     - id: "parents_kids", title: "Детско-родительская карма", numbers: "${m.a}-${m.a1}-${m.a2}"`,
              `  4. id: "karma", emoji: "🌀", title: "Карма и род", subtitle: "Кармический хвост, уроки 40 лет и родовые задачи" -> items:`,
              `     - id: "karmic_tail", title: "Кармический хвост и задачи прошлых воплощений", numbers: "${m.karmicTail.join('-')}"`,
              `     - id: "spiritual_karma", title: "Духовная карма и задача 40 лет", numbers: "${m.c} · ${m.purposes.spiritual}"`,
              `     - id: "ancestral", title: "Родовые задачи до 7 колена", numbers: "М: ${m.f}/${m.h} · Ж: ${m.g}/${m.i}"`,
              `  5. id: "purpose", emoji: "🧭", title: "Предназначение и прогноз по годам", subtitle: "Личное, социальное, духовное и энергии лет" -> items:`,
              `     - id: "purposes", title: "Предназначение", numbers: "${m.purposes.personal} · ${m.purposes.social} · ${m.purposes.spiritual} · ${m.purposes.planetary}"`,
              `     - id: "years", title: "Разбор по годам", numbers: "${m.yearlyEnergies.map((y) => `${y.age}л: ${y.energy}`).join(' · ')}"`,
              `  6. id: "health", emoji: "🌿", title: "Карта здоровья", subtitle: "Энергетика чакр и бережная профилактика" -> items:`,
              `     - id: "health_risks", title: "Предрасположенность и психосоматика", numbers: "Итог: ${m.chakraTotal.physics}/${m.chakraTotal.energy}/${m.chakraTotal.emotions}"`,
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
                person_name: displayName,
                birth_date: isPair ? `${birthDate} + ${partnerBirthDate}` : birthDate,
                is_pair: isPair,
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
            ...(effectiveIsSelf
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