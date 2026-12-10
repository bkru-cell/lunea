import { consumeReadingOrCheckLimit } from '@/lib/limits';
import { fetchGeminiWithFallback } from '@/lib/gemini';
export const maxDuration = 60;

import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';

interface SignInfo {
  name: string;
  element: string;
}

export interface CompatibilitySection {
  id: string;
  emoji: string;
  title: string;
  subtitle: string;
  content: string;
}

function getSignInfo(dateStr: string): SignInfo {
  const [, mStr, dStr] = (dateStr || '').split('-');
  const m = Number(mStr);
  const d = Number(dStr);
  if ((m === 3 && d >= 21) || (m === 4 && d <= 19))
    return { name: 'Овен', element: 'Огонь' };
  if ((m === 4 && d >= 20) || (m === 5 && d <= 20))
    return { name: 'Телец', element: 'Земля' };
  if ((m === 5 && d >= 21) || (m === 6 && d <= 20))
    return { name: 'Близнецы', element: 'Воздух' };
  if ((m === 6 && d >= 21) || (m === 7 && d <= 22))
    return { name: 'Рак', element: 'Вода' };
  if ((m === 7 && d >= 23) || (m === 8 && d <= 22))
    return { name: 'Лев', element: 'Огонь' };
  if ((m === 8 && d >= 23) || (m === 9 && d <= 22))
    return { name: 'Дева', element: 'Земля' };
  if ((m === 9 && d >= 23) || (m === 10 && d <= 22))
    return { name: 'Весы', element: 'Воздух' };
  if ((m === 10 && d >= 23) || (m === 11 && d <= 21))
    return { name: 'Скорпион', element: 'Вода' };
  if ((m === 11 && d >= 22) || (m === 12 && d <= 21))
    return { name: 'Стрелец', element: 'Огонь' };
  if ((m === 12 && d >= 22) || (m === 1 && d <= 19))
    return { name: 'Козерог', element: 'Земля' };
  if ((m === 1 && d >= 20) || (m === 2 && d <= 18))
    return { name: 'Водолей', element: 'Воздух' };
  return { name: 'Рыбы', element: 'Вода' };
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
      isCustomPair = false,
      pairType = 'wm',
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
        }
        if (dbMem) userMemory = dbMem;
      } catch {
        // Работаем с переданными данными
      }
    }

    const seed = `${firstPersonBirthDate}:${partnerBirthDate}:${firstPersonName.toLowerCase()}:${cleanPartnerName.toLowerCase()}`
      .split('')
      .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);

    let score = 68 + (seed % 27);
    const userSign = getSignInfo(firstPersonBirthDate);
    const partnerSign = getSignInfo(partnerBirthDate);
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
      user_sign: userSign.name,
      partner_sign: partnerSign.name,
      short_summary: `Союз ${userSign.name} (${userSign.element}) и ${partnerSign.name} (${partnerSign.element}): яркое притяжение и живой обмен энергией, где важно бережно слышать ритм друг друга.`,
      attraction: `Союз ${userSign.name} (${userSign.element}) и ${partnerSign.name} (${partnerSign.element}) держится на живом интересе и разном ритме — они способны хорошо дополнять друг друга.`,
      conflict_trigger:
        'Напряжение возникает, когда один уходит в молчание или закрытость, а другой пытается сразу прояснить всё до конца.',
      closeness_tip:
        'Лучше всего работает спокойный формат «я чувствую..., мне важно...» без обвинений и ультиматумов.',
      sections: [
        {
          id: 'love',
          emoji: '💕',
          title: 'Любовь, химия и притяжение',
          subtitle: 'Что цепляет друг в друге и как раскрываются чувства',
          content: `Союз стихий ${userSign.element} и ${partnerSign.element} создаёт заметную искру. Они по-разному проявляют симпатию, но именно это различие держит интерес живым.`,
        },
        {
          id: 'sex',
          emoji: '🔥',
          title: 'Секс, страсть и телесная близость',
          subtitle: 'Темперамент, желания и уровень доверия',
          content:
            'Близость в этой паре напрямую зависит от эмоционального фона. Когда между ними нет недосказанности и спешки, страсть раскрывается глубоко и естественно.',
        },
        {
          id: 'family',
          emoji: '🏡',
          title: 'Брак, семья и домашний очаг',
          subtitle: 'Быт, уют, распределение ролей и долгосрочность',
          content:
            'В быту важно заранее договориться о личном пространстве и зоне ответственности, чтобы мелкие привычки не копились в скрытое раздражение.',
        },
        {
          id: 'business',
          emoji: '💼',
          title: 'Бизнес, деньги и общие цели',
          subtitle: 'Совместные проекты, финансы и партнёрство',
          content:
            'Они способны усилить друг друга в общих задачах, если один берёт на себя стратегию и вдохновение, а второй — структуру и контроль деталей.',
        },
      ],
    };

    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    if (geminiKey) {
      try {
        const astroText = !isCustomPair
          ? userMemory?.astro_summary?.summary_text || ''
          : '';

        const pairDescription = isCustomPair
          ? [
              `Женщина: ${firstPersonName}, дата рождения ${firstPersonBirthDate}, знак ${userSign.name} (${userSign.element}).`,
              person1BirthTime ? `Время рождения женщины: ${person1BirthTime}.` : '',
              person1BirthCity ? `Город рождения женщины: ${person1BirthCity}.` : '',
              `Мужчина: ${cleanPartnerName}, дата рождения ${partnerBirthDate}, знак ${partnerSign.name} (${partnerSign.element}).`,
              partnerBirthTime ? `Время рождения мужчины: ${partnerBirthTime}.` : '',
              partnerBirthCity ? `Город рождения мужчины: ${partnerBirthCity}.` : '',
            ]
          : [
              `Пользователь: ${firstPersonName}, дата рождения ${firstPersonBirthDate}, знак ${userSign.name} (${userSign.element}).`,
              astroText ? `Астро-профиль пользователя: ${astroText}.` : '',
              `Партнёр: ${cleanPartnerName}, дата рождения ${partnerBirthDate}, знак ${partnerSign.name} (${partnerSign.element}).`,
              partnerBirthTime ? `Время рождения партнёра: ${partnerBirthTime}.` : '',
              partnerBirthCity ? `Город рождения партнёра: ${partnerBirthCity}.` : '',
            ];

        const promptText = [
          'Ты LUNÉA — глубокий, чуткий астролог-психолог, эксперт по синастрии (совместимости пар).',
          'ПРАВИЛА СТИЛЯ:',
          isCustomPair
            ? `- Пиши живо, красочно, тепло и конкретно на русском языке о паре ${firstPersonName} и ${cleanPartnerName} (в третьем лице: «в их паре», «${firstPersonName} и ${cleanPartnerName}»), без сухих шаблонов, без канцелярита и без фраз «как ИИ».`
            : '- Пиши живо, красочно, тепло и конкретно на русском языке, на «ты», без сухих шаблонов, без канцелярита и без фраз «как ИИ».',
          '- ОБЯЗАТЕЛЬНО объясняй простым человеческим языком любые астрологические термины, которые упоминаешь (что такое синастрия, Венера, Марс, Луна, стихии, кармический урок), чтобы текст был понятен даже тому, кто впервые слышит эти слова.',
          '- Внутри каждого раздела делай 3–4 полноценных абзаца через двойной перенос строки (\\n\\n), с жизненными примерами (как это проявляется в переписке, в постели, в быту, в деньгах) и практическим советом.',
          '- Без пугающего фатализма («они не созданы друг для друга»): показывай и сильные стороны, и зоны роста.',
          '',
          ...pairDescription,
          '',
          'Верни ТОЛЬКО валидный JSON:',
          '- score: целое число общей совместимости от 55 до 96.',
          '- short_summary: яркое резюме этой пары на 2–3 предложения.',
          '- attraction: короткая выжимка притяжения (1–2 предложения).',
          '- conflict_trigger: короткая выжимка триггера ссор (1–2 предложения).',
          '- closeness_tip: короткий главный совет паре (1–2 предложения).',
          '- sections: массив РОВНО из 6 насыщенных разделов (в каждом content по 3–4 абзаца, 8–12 предложений):',
          '  1. id: "love", emoji: "💕", title: "Любовь, химия и притяжение", subtitle: "Как они влюбляются, что их тянет и язык любви" — поясни, что такое синастрия и роль Венеры (планеты любви и вкуса), разбери, чем именно они цепляют друг друга.',
          '  2. id: "sex", emoji: "🔥", title: "Секс, страсть и телесная близость", subtitle: "Темперамент, энергия Марса и химия в постели" — поясни, что Марс отвечает за страсть и импульс, а Луна за телесный комфорт; разбери их темперамент, что заводит обоих и что может гасить желание.',
          '  3. id: "family", emoji: "🏡", title: "Брак, семья и домашний очаг", subtitle: "Быт, уют, эмоциональная безопасность и долгий союз" — поясни, что Луна отвечает за уют и быт; опиши, как они уживаются под одной крышей, как распределяют роли и что делает их дом тёплым.',
          '  4. id: "business", emoji: "💼", title: "Бизнес, деньги и общие цели", subtitle: "Совместные проекты, финансы и деловое партнёрство" — разбери, как они относятся к деньгам, получится ли у них общий бизнес или проект, кто генератор идей, а кто опора, и где возможны споры о финансах.',
          '  5. id: "conflicts", emoji: "⚡", title: "Общение, ссоры и главные триггеры", subtitle: "Почему возникает напряжение и как мириться без обид" — опиши реальные сценарии недопонимания именно этих двух знаков и конкретную формулу, как выходить из ссор.',
          '  6. id: "karma", emoji: "🌀", title: "Кармическая связь и совет паре", subtitle: "Чему они учат друг друга и главный ключ к сближению" — просто объясни понятие кармической задачи пары (зачем они встретились и какой внутренний рост дают друг другу) и дай тёплый практический ориентир.',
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
                user_sign: userSign.name,
                partner_sign: partnerSign.name,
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
      partner_birth_time: partnerBirthTime || null,
      partner_birth_city: partnerBirthCity || null,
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
            partner_birth_time: partnerBirthTime || null,
            partner_birth_city: partnerBirthCity?.trim() || null,
            score,
            analysis,
          })
          .select('*')
          .single();
        if (data) savedPair = data;

        // В личную память чата пишем только «Мои пары», чтобы чужие пары не путали AI-компаньона
        if (!isCustomPair) {
          const prevRel = Array.isArray(userMemory?.relationships_context)
            ? userMemory.relationships_context
            : [];
          const relEntry = `Совместимость с ${cleanPartnerName} (${partnerSign.name}, ${score}%): ${analysis.attraction.slice(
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