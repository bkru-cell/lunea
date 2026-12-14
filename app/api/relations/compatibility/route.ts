import { consumeReadingOrCheckLimit } from '@/lib/limits';
import { fetchGeminiWithFallback } from '@/lib/gemini';
import { calculateAstroChart } from '@/lib/astro';
export const maxDuration = 60;

import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';

export interface CompatibilitySection {
  id: string;
  emoji: string;
  title: string;
  subtitle: string;
  content: string;
}

export async function GET(req: NextRequest) {
  const userId = req.nextUrl.searchParams.get('userId');
  if (!userId) return NextResponse.json({ pairs: [] });

  try {
    const supabase = getSupabaseAdminClient();
    const { data } = await supabase
      .from('compatibility_pairs')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(30);
    return NextResponse.json(
      { pairs: data || [] },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json({ pairs: [] });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      userId,
      isCustomPair = false,
      userBirthDate,
      person1Name,
      person1BirthDate,
      person1BirthTime,
      person1BirthCity,
      partnerName,
      partnerBirthDate,
      partnerBirthTime,
      partnerBirthCity,
    } = body || {};

    if (!partnerName || !partnerBirthDate) {
      return NextResponse.json(
        { error: 'Укажи имя и дату рождения' },
        { status: 400 }
      );
    }

    if (isCustomPair && (!person1Name || !person1BirthDate)) {
      return NextResponse.json(
        { error: 'Укажи имя и дату рождения обоих людей' },
        { status: 400 }
      );
    }

    const cleanPartnerName = String(partnerName).trim();
    const supabase = getSupabaseAdminClient();
    let userMemory: Record<string, any> | null = null;
    let firstPersonName = isCustomPair
      ? String(person1Name || '').trim()
      : 'подруга';
    let firstPersonBirthDate = isCustomPair
      ? String(person1BirthDate)
      : userBirthDate || '1999-05-15';
    let firstPersonBirthTime = isCustomPair ? String(person1BirthTime || '').trim() : '';
    let firstPersonBirthCity = isCustomPair ? String(person1BirthCity || '').trim() : '';

    if (userId && !isCustomPair) {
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
          firstPersonName =
            dbUser.display_name || dbUser.first_name || 'подруга';
          if (dbUser.birth_date) firstPersonBirthDate = dbUser.birth_date;
          if (dbUser.birth_time) firstPersonBirthTime = dbUser.birth_time;
          if (dbUser.birth_city) firstPersonBirthCity = dbUser.birth_city;
        }
        if (dbMem) userMemory = dbMem;
      } catch {
        // Работаем с переданными данными
      }
    }

    const cleanPartnerTime = String(partnerBirthTime || '').trim();
    const cleanPartnerCity = String(partnerBirthCity || '').trim();

    // 1. Проверяем, не считал ли пользователь уже точно такую же пару (кэш)
    if (userId) {
      try {
        const { data: existingPairs } = await supabase
          .from('compatibility_pairs')
          .select('*')
          .eq('user_id', userId)
          .eq('partner_birth_date', partnerBirthDate)
          .order('created_at', { ascending: false })
          .limit(10);

        const match = (existingPairs || []).find((p: any) => {
          const a = p?.analysis || {};
          return (
            Boolean(a.is_custom_pair) === Boolean(isCustomPair) &&
            String(a.person1_birth_date || '') === String(firstPersonBirthDate) &&
            String(p.partner_birth_time || '') === cleanPartnerTime &&
            String(p.partner_birth_city || '').toLowerCase() === cleanPartnerCity.toLowerCase()
          );
        });

        if (match) {
          return NextResponse.json({ pair: match, cached: true });
        }
      } catch {
        // продолжаем расчёт
      }
    }

    // 2. Списываем лимит только для новой пары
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

    // 3. Точный расчёт планет обоих партнёров
    const [p1Astro, p2Astro] = await Promise.all([
      calculateAstroChart(firstPersonBirthDate, firstPersonBirthTime, firstPersonBirthCity),
      calculateAstroChart(partnerBirthDate, cleanPartnerTime, cleanPartnerCity),
    ]);

    const seed = `${firstPersonBirthDate}:${partnerBirthDate}`
      .split('')
      .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);

    let score = 68 + (seed % 27);
    const displayPairTitle = isCustomPair
      ? `${firstPersonName} + ${cleanPartnerName}`
      : cleanPartnerName;

    let analysis: {
      is_custom_pair?: boolean;
      person1_name?: string;
      person1_birth_date?: string;
      person2_name?: string;
      user_sign: string;
      partner_sign: string;
      short_summary: string;
      attraction: string;
      conflict_trigger: string;
      closeness_tip: string;
      sections: CompatibilitySection[];
    } = {
      is_custom_pair: Boolean(isCustomPair),
      person1_name: firstPersonName,
      person1_birth_date: firstPersonBirthDate,
      person2_name: cleanPartnerName,
      user_sign: p1Astro.sun,
      partner_sign: p2Astro.sun,
      short_summary: `Союз ${p1Astro.sun} (${p1Astro.sunElement}) и ${p2Astro.sun} (${p2Astro.sunElement}): яркое притяжение и живой обмен энергией.`,
      attraction: `Союз ${p1Astro.sun} и ${p2Astro.sun} держится на живом интересе и разном ритме.`,
      conflict_trigger:
        'Напряжение возникает, когда один уходит в молчание, а другой пытается сразу прояснить всё до конца.',
      closeness_tip:
        'Лучше всего работает спокойный формат «я чувствую..., мне важно...» без обвинений.',
      sections: [
        {
          id: 'karma',
          emoji: '✨',
          title: 'Зачем вы встретились и кармические уроки',
          subtitle: 'Смысл встречи, цели пары и чему вы учите друг друга',
          content: `Союз стихий ${p1Astro.sunElement} и ${p2Astro.sunElement} учит обоих балансу между личными границами и глубоким доверием.`,
        },
        {
          id: 'love',
          emoji: '💕',
          title: 'Любовь, роли и духовная близость',
          subtitle: 'Как ведут себя женщина и мужчина, притяжение и язык любви',
          content: `Венера в знаке ${p1Astro.venus} и Венера в знаке ${p2Astro.venus} создают заметную искру и особенный стиль сближения.`,
        },
        {
          id: 'sex',
          emoji: '🔥',
          title: 'Секс, страсть и телесная близость',
          subtitle: 'Темперамент, энергия Марса и химия в постели',
          content: `Марс в знаке ${p1Astro.mars} и Марс в знаке ${p2Astro.mars} задают яркий темперамент и динамику притяжения.`,
        },
        {
          id: 'family',
          emoji: '🏡',
          title: 'Быт, семья и ресурсы пары',
          subtitle: 'От чего наполняется пара, домашний очаг и общие планы',
          content: `Луны в знаках ${p1Astro.moon} и ${p2Astro.moon} показывают, что для уюта обоим важна эмоциональная честность и личное пространство.`,
        },
        {
          id: 'business',
          emoji: '💼',
          title: 'Деньги в паре и общие цели',
          subtitle: 'Финансовая энергия, проекты и поддержка друг друга',
          content:
            'Они способны усилить друг друга в общих задачах, если заранее договорятся о ролях и зонах ответственности.',
        },
        {
          id: 'conflicts',
          emoji: '⚡',
          title: 'Сложности, риски и что проработать каждому',
          subtitle: 'Возможные причины отдаления и главные точки роста',
          content:
            'Главный риск — копить недосказанность. Регулярные честные разговоры без ультиматумов быстро возвращают тепло.',
        },
      ],
    };

    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    if (geminiKey) {
      try {
        const pairDescription = [
          `${isCustomPair ? 'Женщина' : 'Пользователь'}: ${firstPersonName}, дата ${firstPersonBirthDate}. Точные планеты: Солнце — ${p1Astro.sun} (${p1Astro.sunElement}), Луна — ${p1Astro.moon}, Венера — ${p1Astro.venus}, Марс — ${p1Astro.mars}.`,
          `${isCustomPair ? 'Мужчина' : 'Партнёр'}: ${cleanPartnerName}, дата ${partnerBirthDate}. Точные планеты: Солнце — ${p2Astro.sun} (${p2Astro.sunElement}), Луна — ${p2Astro.moon}, Венера — ${p2Astro.venus}, Марс — ${p2Astro.mars}.`,
        ];

        const promptText = [
          'Ты LUNÉA — глубокий, чуткий астролог-психолог, эксперт по синастрии (совместимости пар).',
          'ПРАВИЛА:',
          '- Используй ТОЛЬКО указанные ниже рассчитанные планеты. ЗАПРЕЩЕНО менять знаки.',
          isCustomPair
            ? `- Пиши живо, тепло и конкретно на русском языке о паре ${firstPersonName} и ${cleanPartnerName} (в третьем лице), без шаблонов и фраз «как ИИ».`
            : '- Пиши живо, тепло и конкретно на русском языке, на «ты», без шаблонов и фраз «как ИИ».',
          '- Объясняй простым языком астрологические термины (синастрия, Венера, Марс, Луна, кармический урок).',
          '- Внутри каждого раздела делай 3–4 полноценных абзаца через двойной перенос строки (\\n\\n).',
          '- Без пугающего фатализма: показывай и сильные стороны, и зоны роста.',
          '',
          ...pairDescription,
          '',
          'Верни ТОЛЬКО валидный JSON:',
          '- score: целое число общей совместимости от 55 до 96.',
          '- short_summary: яркое резюме этой пары на 2–3 предложения.',
          '- attraction: короткая выжимка притяжения (1–2 предложения).',
          '- conflict_trigger: короткая выжимка триггера ссор (1–2 предложения).',
          '- closeness_tip: короткий главный совет паре (1–2 предложения).',
          '- sections: массив РОВНО из 6 насыщенных разделов:',
          '  1. id: "karma", emoji: "✨", title: "Зачем вы встретились и кармические уроки", subtitle: "Смысл встречи, цели внутри пары и главные уроки" — раскрой, для чего они встретились, какие общие цели стоят перед парой и какой кармический урок им важно пройти.',
          '  2. id: "love", emoji: "💕", title: "Любовь, роли и духовная близость", subtitle: "Как ведут себя женщина и мужчина, притяжение и глубина связи" — опираясь на Венеры и Солнца, распиши, как ведёт себя женщина в паре, как ведёт себя мужчина, и в чём их духовная близость.',
          '  3. id: "sex", emoji: "🔥", title: "Секс, страсть и телесная близость", subtitle: "Темперамент, энергия Марса и химия в постели" — опираясь на Марсы и Луны, разбери темперамент, что заводит обоих и что может гасить желание.',
          '  4. id: "family", emoji: "🏡", title: "Быт, семья и ресурсы пары", subtitle: "От чего наполняется пара, домашний очаг и общие планы" — опираясь на Луны, опиши, от чего пара наполняется энергией, как уживаются в быту и как выстраивают долгосрочный союз.',
          '  5. id: "business", emoji: "💼", title: "Деньги в паре и общие цели", subtitle: "Финансовая энергия, проекты и партнёрство" — разбери, как устроены деньги в паре, что усиливает их доход вместе и где возможны финансовые разногласия.',
          '  6. id: "conflicts", emoji: "⚡", title: "Сложности, риски и что проработать каждому", subtitle: "Возможные причины отдаления и точки роста для обоих" — разбери главные сложности, возможную причину расставания на уровне души и отдельными абзацами напиши, что важно проработать женщине и что важно проработать мужчине.',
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
                    score: { type: 'INTEGER' },
                    short_summary: { type: 'STRING' },
                    attraction: { type: 'STRING' },
                    conflict_trigger: { type: 'STRING' },
                    closeness_tip: { type: 'STRING' },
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
                    'score',
                    'short_summary',
                    'attraction',
                    'conflict_trigger',
                    'closeness_tip',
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
              if (
                typeof parsed.score === 'number' &&
                parsed.score >= 50 &&
                parsed.score <= 99
              ) {
                score = Math.round(parsed.score);
              }
              analysis = {
                is_custom_pair: Boolean(isCustomPair),
                person1_name: firstPersonName,
                person1_birth_date: firstPersonBirthDate,
                person2_name: cleanPartnerName,
                user_sign: p1Astro.sun,
                partner_sign: p2Astro.sun,
                short_summary: parsed.short_summary || analysis.short_summary,
                attraction: parsed.attraction || analysis.attraction,
                conflict_trigger:
                  parsed.conflict_trigger || analysis.conflict_trigger,
                closeness_tip: parsed.closeness_tip || analysis.closeness_tip,
                sections: parsed.sections,
              };
            }
          }
        }
      } catch {
        // Оставляем базовый разбор
      }
    }

    let savedPair = {
      id: `pair-${Date.now()}`,
      partner_name: displayPairTitle,
      partner_birth_date: partnerBirthDate,
      partner_birth_time: cleanPartnerTime || null,
      partner_birth_city: cleanPartnerCity || null,
      score,
      analysis,
      created_at: new Date().toISOString(),
    };

    try {
      if (userId) {
        const { data } = await supabase
          .from('compatibility_pairs')
          .insert({
            user_id: userId,
            partner_name: displayPairTitle,
            partner_birth_date: partnerBirthDate,
            partner_birth_time: cleanPartnerTime || null,
            partner_birth_city: cleanPartnerCity || null,
            score,
            analysis,
          })
          .select('*')
          .single();
        if (data) savedPair = data;

        if (!isCustomPair) {
          const prevRel = Array.isArray(userMemory?.relationships_context)
            ? userMemory.relationships_context
            : [];
          const relEntry = `Совместимость с ${cleanPartnerName} (${p2Astro.sun}, ${score}%): ${analysis.attraction.slice(
            0,
            140
          )}`;

          await supabase.from('user_memory').upsert({
            user_id: userId,
            astro_summary: userMemory?.astro_summary || {},
            facts: userMemory?.facts || [],
            recent_tarot: userMemory?.recent_tarot || [],
            mood_history: userMemory?.mood_history || [],
            relationships_context: [...prevRel, relEntry].slice(-10),
            updated_at: new Date().toISOString(),
          });
        }
      }
    } catch {
      // В режиме предпросмотра возвращаем рассчитанную пару без падения
    }

    return NextResponse.json({ pair: savedPair });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Compatibility error' },
      { status: 500 }
    );
  }
}