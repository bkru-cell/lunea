import { NextRequest, NextResponse } from 'next/server';
import { consumeReadingOrCheckLimit } from '@/lib/limits';
import { fetchGeminiWithFallback } from '@/lib/gemini';
import { calculateAstroChart, WheelPlanet } from '@/lib/astro';
import { getSupabaseAdminClient } from '@/lib/supabase';

export const maxDuration = 60;

export interface CompatibilitySection {
  id: string;
  emoji: string;
  title: string;
  subtitle: string;
  content: string;
}

export interface CompatibilitySubItem {
  id: string;
  title: string;
  meta: string;
  content: string;
}

export interface CompatibilityChapter {
  id: string;
  emoji: string;
  title: string;
  subtitle: string;
  items: CompatibilitySubItem[];
}

export interface SynastryAspect {
  p1: string;
  p2: string;
  type: 'conjunction' | 'sextile' | 'square' | 'trine' | 'opposition';
  label: string;
  harmonious: boolean;
  orb: number;
}

function calculateSynastryAspects(
  planets1: WheelPlanet[],
  planets2: WheelPlanet[]
): SynastryAspect[] {
  const defs: Array<{
    type: SynastryAspect['type'];
    label: string;
    angle: number;
    orb: number;
    harmonious: boolean;
  }> = [
    { type: 'conjunction', label: 'Соединение', angle: 0, orb: 7, harmonious: true },
    { type: 'sextile', label: 'Секстиль', angle: 60, orb: 5, harmonious: true },
    { type: 'square', label: 'Квадрат', angle: 90, orb: 6, harmonious: false },
    { type: 'trine', label: 'Тригон', angle: 120, orb: 6, harmonious: true },
    { type: 'opposition', label: 'Оппозиция', angle: 180, orb: 7, harmonious: false },
  ];

  const keyIds = new Set([
    'sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'rahu', 'lilith',
  ]);
  const list1 = planets1.filter((p) => keyIds.has(p.id));
  const list2 = planets2.filter((p) => keyIds.has(p.id));
  const found: SynastryAspect[] = [];

  for (const a of list1) {
    for (const b of list2) {
      let diff = Math.abs(a.lon - b.lon);
      if (diff > 180) diff = 360 - diff;

      for (const d of defs) {
        const orb = Math.abs(diff - d.angle);
        if (orb <= d.orb) {
          found.push({
            p1: `${a.symbol} ${a.name}`,
            p2: `${b.symbol} ${b.name}`,
            type: d.type,
            label: d.label,
            harmonious: d.harmonious,
            orb: Math.round(orb * 10) / 10,
          });
          break;
        }
      }
    }
  }

  return found.sort((x, y) => x.orb - y.orb).slice(0, 14);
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
      userName = 'Ты',
      userBirthDate,
      userBirthTime = '',
      userBirthCity = '',
      person1Name,
      person1BirthDate,
      person1BirthTime = '',
      person1BirthCity = '',
      partnerName,
      partnerBirthDate,
      partnerBirthTime = '',
      partnerBirthCity = '',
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
    const cleanPartnerTime = String(partnerBirthTime || '').trim();
    const cleanPartnerCity = String(partnerBirthCity || '').trim();

    const firstPersonName = isCustomPair
      ? String(person1Name || 'Человек 1').trim()
      : String(userName || 'Ты').trim();
    const firstPersonBirthDate = isCustomPair
      ? String(person1BirthDate || '').trim()
      : String(userBirthDate || '2000-01-01').trim();
    const firstPersonBirthTime = isCustomPair
      ? String(person1BirthTime || '').trim()
      : String(userBirthTime || '').trim();
    const firstPersonBirthCity = isCustomPair
      ? String(person1BirthCity || '').trim()
      : String(userBirthCity || '').trim();

    const displayPairTitle = isCustomPair
      ? `${firstPersonName} + ${cleanPartnerName}`
      : cleanPartnerName;

    const supabase = getSupabaseAdminClient();
    const isRealUser = Boolean(userId) && userId !== '00000000-0000-0000-0000-000000000001';
    let userMemory: any = null;

    // 1. Проверка кэша (только если уже в новом формате chapters)
    if (isRealUser) {
      try {
        const [{ data: mem }, { data: existingPairs }] = await Promise.all([
          supabase.from('user_memory').select('*').eq('user_id', userId).maybeSingle(),
          supabase
            .from('compatibility_pairs')
            .select('*')
            .eq('user_id', userId)
            .eq('partner_birth_date', partnerBirthDate)
            .order('created_at', { ascending: false })
            .limit(10),
        ]);
        userMemory = mem;

        const match = (existingPairs || []).find(
          (p: any) =>
            p?.partner_name?.toLowerCase() === displayPairTitle.toLowerCase() &&
            Boolean(p?.analysis?.is_custom_pair) === Boolean(isCustomPair) &&
            Array.isArray(p?.analysis?.chapters) &&
            p.analysis.chapters.length > 0
        );
        if (match) {
          return NextResponse.json({ pair: match, cached: true });
        }
      } catch {
        // продолжаем расчёт
      }
    }

    // 2. Проверка и списание лимита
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

    // 3. Честный астрономический расчёт обеих карт и синастрии
    const [p1Astro, p2Astro] = await Promise.all([
      calculateAstroChart(firstPersonBirthDate, firstPersonBirthTime, firstPersonBirthCity),
      calculateAstroChart(partnerBirthDate, cleanPartnerTime, cleanPartnerCity),
    ]);

    const synastry = calculateSynastryAspects(p1Astro.wheel.planets, p2Astro.wheel.planets);
    const harmCount = synastry.filter((a) => a.harmonious).length;
    const tenseCount = synastry.filter((a) => !a.harmonious).length;

    const rawScore = Math.round(
      62 +
        harmCount * 3.5 -
        tenseCount * 2.2 +
        (p1Astro.sunElement === p2Astro.sunElement ? 6 : 0)
    );
    const score = Math.max(48, Math.min(96, rawScore));

    const aspectsText =
      synastry.length > 0
        ? synastry
            .map(
              (a) =>
                `${a.p1} (${firstPersonName}) — ${a.label} — ${a.p2} (${cleanPartnerName}), орб ${a.orb}° (${
                  a.harmonious ? 'гармоничный' : 'напряжённый'
                })`
            )
            .join('; ')
        : 'Ярко выраженных точных мажорных аспектов мало — связь строится через знаки и свободный выбор.';

    let analysis: {
      is_custom_pair: boolean;
      user_sign: string;
      partner_sign: string;
      short_summary: string;
      attraction: string;
      conflict_trigger: string;
      closeness_tip: string;
      synastry_aspects: SynastryAspect[];
      sections: CompatibilitySection[];
      chapters: CompatibilityChapter[];
    } = {
      is_custom_pair: Boolean(isCustomPair),
      user_sign: p1Astro.sun,
      partner_sign: p2Astro.sun,
      short_summary: `Союз ${firstPersonName} (${p1Astro.sun}) и ${cleanPartnerName} (${p2Astro.sun}): живое сочетание энергий с потенциалом ${score}%.`,
      attraction: `Притяжение держится на связке Венеры (${p1Astro.venus} / ${p2Astro.venus}) и Марса (${p1Astro.mars} / ${p2Astro.mars}).`,
      conflict_trigger: `Острые углы могут возникать из-за разного темпа реакций по Луне (${p1Astro.moon} и ${p2Astro.moon}).`,
      closeness_tip: 'Говорите о чувствах прямо, не додумывая мотивы друг друга.',
      synastry_aspects: synastry,
      sections: [],
      chapters: [],
    };

    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    if (geminiKey) {
      try {
        const promptText = [
          'Ты LUNÉA — чуткий, честный астролог-синастрист и психолог отношений.',
          'КРИТИЧЕСКИ ВАЖНО:',
          '- Все планеты и синастрические аспекты ниже уже точно рассчитаны. ЗАПРЕЩЕНО менять знаки или придумывать несуществующие аспекты.',
          '- Пиши живо, тепло, честно и по делу (на «ты»), без канцелярита и без слащавых клише. В каждом подпункте — 2–3 содержательных абзаца.',
          '',
          `ПАРА: ${firstPersonName} (${firstPersonBirthDate}) и ${cleanPartnerName} (${partnerBirthDate}). Индекс совместимости: ${score}%.`,
          `${firstPersonName}: Солнце ${p1Astro.sun}, Луна ${p1Astro.moon}, Венера ${p1Astro.venus}, Марс ${p1Astro.mars}, Меркурий ${p1Astro.mercury}, Раху ${p1Astro.rahu}, Лилит ${p1Astro.lilith}.`,
          `${cleanPartnerName}: Солнце ${p2Astro.sun}, Луна ${p2Astro.moon}, Венера ${p2Astro.venus}, Марс ${p2Astro.mars}, Меркурий ${p2Astro.mercury}, Раху ${p2Astro.rahu}, Лилит ${p2Astro.lilith}.`,
          `РЕАЛЬНЫЕ АСПЕКТЫ СИНАСТРИИ: ${aspectsText}`,
          '',
          'Верни ТОЛЬКО валидный JSON:',
          '- short_summary: честное и яркое резюме пары на 2–3 предложения.',
          '- attraction: 1–2 предложения о главном притяжении.',
          '- conflict_trigger: 1–2 предложения о главном триггере ссор.',
          '- closeness_tip: 1–2 предложения, как сближаться.',
          '- chapters: массив РОВНО из 6 глав:',
          `  1. id: "chemistry", emoji: "🔥", title: "Химия, страсть и притяжение", subtitle: "Искра, темперамент и языки любви" -> items:`,
          `     - id: "spark", title: "Первая искра и магнетизм", meta: "☉ ${p1Astro.sun}/${p2Astro.sun} · ♀ ${p1Astro.venus}/${p2Astro.venus}"`,
          `     - id: "passion", title: "Темперамент и интимная химия", meta: "♀ ${p1Astro.venus}/${p2Astro.venus} · ♂ ${p1Astro.mars}/${p2Astro.mars}"`,
          `     - id: "love_lang", title: "Языки любви и романтика", meta: "♀ ${p1Astro.venus} + ♀ ${p2Astro.venus}"`,
          `  2. id: "emotions", emoji: "💬", title: "Эмоции, общение и быт", subtitle: "Уют, диалог и совместная жизнь" -> items:`,
          `     - id: "comfort", title: "Эмоциональный уют и нежность", meta: "☽ ${p1Astro.moon} + ☽ ${p2Astro.moon}"`,
          `     - id: "talk", title: "Как вы разговариваете и миритесь", meta: "☿ ${p1Astro.mercury} + ☿ ${p2Astro.mercury}"`,
          `     - id: "daily", title: "Совместная жизнь и быт", meta: "☽ ${p1Astro.moon}/${p2Astro.moon} · ♂ ${p1Astro.mars}/${p2Astro.mars}"`,
          `  3. id: "conflicts", emoji: "⚡", title: "Острые углы и красные флаги", subtitle: "Триггеры ссор, ревность и как мириться" -> items:`,
          `     - id: "triggers", title: "Главные триггеры и причины ссор", meta: "Напряжённых аспектов: ${tenseCount}"`,
          `     - id: "jealousy", title: "Ревность, контроль и границы", meta: "⚸ ${p1Astro.lilith}/${p2Astro.lilith} · ♂ ${p1Astro.mars}/${p2Astro.mars}"`,
          `     - id: "reconcile", title: "Инструкция, как мириться без потерь", meta: "☽ ${p1Astro.moon} · ☿ ${p2Astro.mercury}"`,
          `  4. id: "longterm", emoji: "💎", title: "Верность, опора и потенциал на годы", subtitle: "Прочность союза, цели и финансы" -> items:`,
          `     - id: "stability", title: "Серьёзность и проверка временем", meta: "☉ ${p1Astro.sun}/${p2Astro.sun} · Гармоничных аспектов: ${harmCount}"`,
          `     - id: "growth", title: "Общие цели, рост и финансы", meta: "Потенциал пары: ${score}%"`,
          `  5. id: "karma", emoji: "🌀", title: "Кармическая связь и уроки пары", subtitle: "Зачем вы встретились и где иллюзии" -> items:`,
          `     - id: "nodes", title: "Зачем вы встретились", meta: "☊ ${p1Astro.rahu} + ☊ ${p2Astro.rahu}"`,
          `     - id: "lilith", title: "Эмоциональные качели и искушения", meta: "⚸ ${p1Astro.lilith} + ⚸ ${p2Astro.lilith}"`,
          `  6. id: "keys", emoji: "✨", title: "Ключи к сердцу и честный итог", subtitle: "Что цепляет партнёра и главный совет" -> items:`,
          `     - id: "partner_key", title: "Что цепляет партнёра на самом деле", meta: "${cleanPartnerName}: ☽ ${p2Astro.moon} · ♀ ${p2Astro.venus}"`,
          `     - id: "verdict", title: "Главный совет для вашего союза", meta: "Итог: ${score}%"`,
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
                    attraction: { type: 'STRING' },
                    conflict_trigger: { type: 'STRING' },
                    closeness_tip: { type: 'STRING' },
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
                                meta: { type: 'STRING' },
                                content: { type: 'STRING' },
                              },
                              required: ['id', 'title', 'meta', 'content'],
                            },
                          },
                        },
                        required: ['id', 'emoji', 'title', 'subtitle', 'items'],
                      },
                    },
                  },
                  required: [
                    'short_summary',
                    'attraction',
                    'conflict_trigger',
                    'closeness_tip',
                    'chapters',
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
            if (Array.isArray(parsed.chapters) && parsed.chapters.length > 0) {
              analysis = {
                ...analysis,
                short_summary: parsed.short_summary || analysis.short_summary,
                attraction: parsed.attraction || analysis.attraction,
                conflict_trigger: parsed.conflict_trigger || analysis.conflict_trigger,
                closeness_tip: parsed.closeness_tip || analysis.closeness_tip,
                chapters: parsed.chapters,
              };
            }
          }
        }
      } catch {
        // оставляем базовый результат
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
      if (isRealUser) {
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
      // возвращаем рассчитанную пару без падения
    }

    return NextResponse.json({ pair: savedPair });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Compatibility error' },
      { status: 500 }
    );
  }
}