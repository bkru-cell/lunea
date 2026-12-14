import { NextRequest, NextResponse } from 'next/server';
import { consumeReadingOrCheckLimit } from '@/lib/limits';
import { fetchGeminiWithFallback } from '@/lib/gemini';
import { getSupabaseAdminClient } from '@/lib/supabase';
import { calculateAstroChart, NatalWheelData } from '@/lib/astro';

export const maxDuration = 60;

export interface NatalSection {
  id: string;
  emoji: string;
  title: string;
  subtitle: string;
  content: string;
}

export interface NatalSubItem {
  id: string;
  title: string;
  meta: string;
  content: string;
}

export interface NatalChapter {
  id: string;
  emoji: string;
  title: string;
  subtitle: string;
  items: NatalSubItem[];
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
  chapters?: NatalChapter[];
  wheel?: NatalWheelData;
  created_at: string;
}

const ASPECT_LABELS: Record<string, string> = {
  conjunction: 'Соединение',
  sextile: 'Секстиль',
  square: 'Квадрат',
  trine: 'Тригон',
  opposition: 'Оппозиция',
};

export async function GET(req: NextRequest) {
  const userId = req.nextUrl.searchParams.get('userId');
  if (!userId || userId === '00000000-0000-0000-0000-000000000001') {
    return NextResponse.json({ chart: null }, { headers: { 'Cache-Control': 'no-store' } });
  }
  try {
    const supabase = getSupabaseAdminClient();
    const { data } = await supabase
      .from('user_memory')
      .select('astro_summary')
      .eq('user_id', userId)
      .maybeSingle();

    return NextResponse.json(
      { chart: data?.astro_summary?._natal_chart || null },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json({ chart: null }, { headers: { 'Cache-Control': 'no-store' } });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { userId, isSelf = true, name = 'Ты', birthDate, birthTime = '', birthCity = '' } = body || {};

    if (!birthDate) {
      return NextResponse.json({ error: 'Укажи дату рождения для расчёта карты' }, { status: 400 });
    }

    const cleanName = String(name || 'Ты').trim();
    const cacheKey = `v3|${String(birthDate).trim()}|${String(birthTime).trim()}|${String(birthCity).trim().toLowerCase()}`;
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

        const cached: NatalChartResult | undefined = mem?.astro_summary?._natal_cache?.[cacheKey];
        if (cached && Array.isArray(cached.chapters) && cached.chapters.length > 0) {
          return NextResponse.json({
            chart: { ...cached, person_name: cleanName },
            cached: true,
          });
        }
      } catch {
        // продолжаем расчёт
      }
    }

    // 2. Списываем разбор только при новом расчёте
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

    // 3. Честный астрономический расчёт
    const calc = await calculateAstroChart(birthDate, birthTime, birthCity);
    const byId = Object.fromEntries(calc.wheel.planets.map((p) => [p.id, p]));
    const fmtP = (id: string) => {
      const p = byId[id];
      if (!p) return '—';
      const housePart = p.house ? `, ${p.house} дом` : '';
      const rPart = p.retrograde && id !== 'rahu' && id !== 'ketu' ? ' (R)' : '';
      return `${p.sign} ${p.degreeInSign}°${rPart}${housePart}`;
    };

    const retroList = calc.wheel.planets
      .filter((p) => p.retrograde && p.id !== 'rahu' && p.id !== 'ketu')
      .map((p) => `${p.name} в ${p.sign}${p.house ? ` (${p.house} дом)` : ''}`);

    const aspectsLines = calc.wheel.aspects
      .slice(0, 12)
      .map((a) => `${byId[a.from]?.name || a.from} — ${ASPECT_LABELS[a.type] || a.type} — ${byId[a.to]?.name || a.to} (орб ${a.orb}°)`);

    const housesSummary = calc.hasExactTime && calc.wheel.houseCusps
      ? calc.wheel.houseCusps
          .map((h) => `${h.house} дом: ${h.sign} ${h.degreeInSign}° (управитель ${h.ruler})`)
          .join('; ')
      : 'Время рождения не указано — сетка домов и Асцендент не строятся (космограмма).';

    let chart: NatalChartResult = {
      person_name: cleanName,
      birth_date: birthDate,
      birth_time: birthTime || undefined,
      birth_city: birthCity || undefined,
      sun_sign: calc.sun,
      moon_sign: calc.moon,
      ascendant_sign: calc.ascendant,
      short_summary: `Натальная карта для ${cleanName}: Солнце — ${fmtP('sun')}, Луна — ${fmtP('moon')}, Асцендент — ${calc.ascendant}.`,
      sections: [],
      chapters: [],
      wheel: calc.wheel,
      created_at: new Date().toISOString(),
    };

    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    if (geminiKey) {
      try {
        const promptText = [
          'Ты LUNÉA — глубокий, честный астролог и психолог.',
          'КРИТИЧЕСКИ ВАЖНО:',
          '- Все положения планет, домов, узлов, Лилит, Селены, Парса Фортуны и аспектов ниже уже точно рассчитаны. ЗАПРЕЩЕНО менять знаки, градусы или дома.',
          '- Если время рождения не указано, НЕ выдумывай дома, Асцендент или MC — честно опирайся на космограмму.',
          '- Пиши тепло, живо и понятно (на «ты»), без канцелярита. В каждом подпункте — 2–3 содержательных абзаца (суть, плюсы, риски и практический совет).',
          '',
          `Имя: ${cleanName}. Дата: ${birthDate}${birthTime ? `, время: ${birthTime}` : ''}${birthCity ? `, город: ${birthCity}` : ''}.`,
          `ПЛАНЕТЫ И ТОЧКИ:`,
          `- Солнце: ${fmtP('sun')}`,
          `- Луна: ${fmtP('moon')}`,
          `- Меркурий: ${fmtP('mercury')}`,
          `- Венера: ${fmtP('venus')}`,
          `- Марс: ${fmtP('mars')}`,
          `- Юпитер: ${fmtP('jupiter')}`,
          `- Сатурн: ${fmtP('saturn')}`,
          `- Уран: ${fmtP('uranus')}`,
          `- Нептун: ${fmtP('neptune')}`,
          `- Плутон: ${fmtP('pluto')}`,
          `- Раху (Сев. узел): ${fmtP('rahu')}`,
          `- Кету (Юж. узел): ${fmtP('ketu')}`,
          `- Лилит: ${fmtP('lilith')}`,
          `- Селена: ${fmtP('selena')}`,
          `- Парс Фортуны: ${calc.hasExactTime ? fmtP('fortune') : 'нужно время рождения'}`,
          `- Асцендент (AC): ${calc.ascendant}`,
          `- Середина неба (MC): ${calc.mc || 'нужно время рождения'}`,
          `РЕТРОГРАДНЫЕ ПЛАНЕТЫ: ${retroList.length ? retroList.join(', ') : 'нет'}.`,
          `ДОМА: ${housesSummary}`,
          `ГЛАВНЫЕ АСПЕКТЫ: ${aspectsLines.join('; ') || 'нет данных'}.`,
          '',
          'Верни ТОЛЬКО валидный JSON:',
          '- short_summary: яркий портрет карты на 2–3 предложения.',
          '- chapters: массив РОВНО из 6 глав:',
          `  1. id: "core", emoji: "✨", title: "Личность, Асцендент и MC", subtitle: "Ядро характера, эмоции и социальная вершина" -> items:`,
          `     - id: "sun", title: "Солнце: жизненная сила и эго", meta: "${fmtP('sun')}"`,
          `     - id: "moon", title: "Луна: эмоции, душа и зона комфорта", meta: "${fmtP('moon')}"`,
          `     - id: "ac_mc", title: "Асцендент (AC) и Середина неба (MC)", meta: "AC: ${calc.ascendant} · MC: ${calc.mc || '—'}"`,
          `  2. id: "love_mind", emoji: "💕", title: "Любовь, страсть и общение", subtitle: "Венера, Марс и Меркурий в знаках и домах" -> items:`,
          `     - id: "venus", title: "Венера: любовь, красота и притяжение", meta: "${fmtP('venus')}"`,
          `     - id: "mars", title: "Марс: энергия, действия и сексуальность", meta: "${fmtP('mars')}"`,
          `     - id: "mercury", title: "Меркурий: мышление, речь и решения", meta: "${fmtP('mercury')}"`,
          `  3. id: "growth", emoji: "💼", title: "Деньги, удача и масштаб", subtitle: "Юпитер, Сатурн и Парс Фортуны" -> items:`,
          `     - id: "jupiter", title: "Юпитер: удача, рост и расширение", meta: "${fmtP('jupiter')}"`,
          `     - id: "saturn", title: "Сатурн: опора, дисциплина и зрелость", meta: "${fmtP('saturn')}"`,
          `     - id: "fortune", title: "Парс Фортуны: точка естественного везения", meta: "${calc.hasExactTime ? fmtP('fortune') : 'Нужно время рождения'}"`,
          `  4. id: "karma", emoji: "🌀", title: "Карма, узлы, Лилит и Селена", subtitle: "Вектор души, тень, светлый ресурс и ретроградность" -> items:`,
          `     - id: "nodes", title: "Лунные узлы (Раху и Кету)", meta: "Раху: ${fmtP('rahu')} · Кету: ${fmtP('ketu')}"`,
          `     - id: "lilith_selena", title: "Лилит (тень) и Селена (светлая защита)", meta: "Лилит: ${fmtP('lilith')} · Селена: ${fmtP('selena')}"`,
          `     - id: "retro", title: "Ретроградные планеты и кармические уроки", meta: "${retroList.length ? retroList.map((r) => r.split(' ')[0]).join(', ') : 'Без ретро-планет'}"`,
          `  5. id: "houses", emoji: "🏛️", title: "Ключевые дома натальной карты", subtitle: "Сферы жизни, где раскрываются ваши планеты" -> items:`,
          `     - id: "houses_self", title: "Личность и финансы (1 и 2 дома)", meta: "${calc.hasExactTime && calc.wheel.houseCusps ? `1д: ${calc.wheel.houseCusps[0].sign} · 2д: ${calc.wheel.houseCusps[1].sign}` : 'Космограмма'}"`,
          `     - id: "houses_love", title: "Семья, романтика и брак (4, 5 и 7 дома)", meta: "${calc.hasExactTime && calc.wheel.houseCusps ? `4д: ${calc.wheel.houseCusps[3].sign} · 5д: ${calc.wheel.houseCusps[4].sign} · 7д: ${calc.wheel.houseCusps[6].sign}` : 'Космограмма'}"`,
          `     - id: "houses_career", title: "Работа, карьера и союзники (6, 10 и 11 дома)", meta: "${calc.hasExactTime && calc.wheel.houseCusps ? `6д: ${calc.wheel.houseCusps[5].sign} · 10д: ${calc.wheel.houseCusps[9].sign} · 11д: ${calc.wheel.houseCusps[10].sign}` : 'Космограмма'}"`,
          `  6. id: "outer_aspects", emoji: "🌌", title: "Высшие планеты и главные аспекты", subtitle: "Уран, Нептун, Плутон и ключевые связки карты" -> items:`,
          `     - id: "outer", title: "Уран, Нептун и Плутон", meta: "♅ ${calc.wheel.planets.find((p) => p.id === 'uranus')?.sign} · ♆ ${calc.wheel.planets.find((p) => p.id === 'neptune')?.sign} · ♇ ${calc.wheel.planets.find((p) => p.id === 'pluto')?.sign}"`,
          `     - id: "aspects", title: "Главные аспекты карты", meta: "${aspectsLines.length} ключевых аспектов"`,
        ].join('\n');

        const aiRes = await fetchGeminiWithFallback(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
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
              chart = {
                ...chart,
                short_summary: parsed.short_summary || chart.short_summary,
                chapters: parsed.chapters,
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

        const prevAstro = mem?.astro_summary && typeof mem.astro_summary === 'object' ? mem.astro_summary : {};
        const prevCache = prevAstro._natal_cache && typeof prevAstro._natal_cache === 'object' ? prevAstro._natal_cache : {};

        await supabase.from('user_memory').upsert({
          user_id: userId,
          astro_summary: {
            ...prevAstro,
            ...(isSelf
              ? {
                  sun: calc.sun,
                  moon: calc.moon,
                  ascendant: calc.ascendant,
                  _natal_chart: chart,
                }
              : {}),
            _natal_cache: {
              ...prevCache,
              [cacheKey]: chart,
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

    return NextResponse.json({ chart });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Natal error' },
      { status: 500 }
    );
  }
}