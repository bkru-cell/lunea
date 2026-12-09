import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';

interface SignInfo {
  name: string;
  element: string;
}

function getSignInfo(dateStr: string): SignInfo {
  const [, mStr, dStr] = dateStr.split('-');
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
      .limit(15);
    return NextResponse.json({ pairs: data || [] });
  } catch {
    return NextResponse.json({ pairs: [] });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      userId,
      userBirthDate,
      partnerName,
      partnerBirthDate,
      partnerBirthTime,
      partnerBirthCity,
    } = body || {};

    if (!partnerName || !partnerBirthDate) {
      return NextResponse.json(
        { error: 'Укажи имя и дату рождения партнёра' },
        { status: 400 }
      );
    }

    const cleanPartnerName = String(partnerName).trim();
    const supabase = getSupabaseAdminClient();
    let userMemory: Record<string, any> | null = null;
    let userDisplayName = 'подруга';
    let resolvedUserBirthDate = userBirthDate || '1999-05-15';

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
          userDisplayName =
            dbUser.display_name || dbUser.first_name || 'подруга';
          if (dbUser.birth_date) resolvedUserBirthDate = dbUser.birth_date;
        }
        if (dbMem) userMemory = dbMem;
      } catch {
        // Работаем с переданными данными
      }
    }

    const seed = `${resolvedUserBirthDate}:${partnerBirthDate}:${cleanPartnerName.toLowerCase()}`
      .split('')
      .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);

    let score = 68 + (seed % 27);
    const userSign = getSignInfo(resolvedUserBirthDate);
    const partnerSign = getSignInfo(partnerBirthDate);

    let analysis = {
      user_sign: userSign.name,
      partner_sign: partnerSign.name,
      attraction: `Союз ${userSign.name} (${userSign.element}) и ${partnerSign.name} (${partnerSign.element}) держится на живом интересе и разном ритме — вы способны хорошо дополнять друг друга, если не подменять живые эмоции догадками.`,
      conflict_trigger:
        'Напряжение возникает, когда один уходит в молчание или закрытость, а другой пытается сразу прояснить всё до конца.',
      closeness_tip:
        'Лучше всего работает спокойный формат «я чувствую..., мне важно...» без обвинений и ультиматумов.',
    };

    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    if (geminiKey) {
      try {
        const astroText = userMemory?.astro_summary?.summary_text || '';
        const promptText = [
          'Ты LUNÉA — тёплая, мудрая подруга, которая объединяет астрологию (синастрию) и бережную психологию отношений.',
          'Общайся на «ты», живым русским языком, без канцелярита, без фраз «как ИИ», без фатализма («вы не созданы друг для друга»).',
          '',
          `Девушка: ${userDisplayName}, дата рождения ${resolvedUserBirthDate}, знак ${userSign.name} (${userSign.element}).`,
          astroText ? `Её астро-профиль: ${astroText}.` : '',
          `Партнёр: ${cleanPartnerName}, дата рождения ${partnerBirthDate}, знак ${partnerSign.name} (${partnerSign.element}).`,
          partnerBirthTime ? `Время рождения партнёра: ${partnerBirthTime}.` : '',
          partnerBirthCity ? `Город рождения партнёра: ${partnerBirthCity}.` : '',
          '',
          'Сделай персональный разбор совместимости именно этой пары. Верни ТОЛЬКО валидный JSON:',
          '- score: целое число совместимости от 55 до 96 (реалистично для этой связки стихий).',
          '- attraction: 2–3 живых предложения о том, что именно притягивает их друг к другу с опорой на их знаки и стихии.',
          '- conflict_trigger: 2–3 предложения о главном триггере в ссорах и недопонимании именно в этой паре.',
          '- closeness_tip: 2–3 конкретных тёплых совета, как сближаться и говорить так, чтобы партнёр слышал.',
        ]
          .filter(Boolean)
          .join('\n');

        const aiRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${encodeURIComponent(
            geminiKey
          )}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: promptText }] }],
              generationConfig: {
                temperature: 0.8,
                maxOutputTokens: 2048,
                responseMimeType: 'application/json',
                responseSchema: {
                  type: 'OBJECT',
                  properties: {
                    score: { type: 'INTEGER' },
                    attraction: { type: 'STRING' },
                    conflict_trigger: { type: 'STRING' },
                    closeness_tip: { type: 'STRING' },
                  },
                  required: [
                    'score',
                    'attraction',
                    'conflict_trigger',
                    'closeness_tip',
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
            if (
              parsed.attraction &&
              parsed.conflict_trigger &&
              parsed.closeness_tip
            ) {
              if (
                typeof parsed.score === 'number' &&
                parsed.score >= 50 &&
                parsed.score <= 99
              ) {
                score = Math.round(parsed.score);
              }
              analysis = {
                user_sign: userSign.name,
                partner_sign: partnerSign.name,
                attraction: parsed.attraction,
                conflict_trigger: parsed.conflict_trigger,
                closeness_tip: parsed.closeness_tip,
              };
            }
          }
        }
      } catch {
        // Оставляем бережный базовый разбор
      }
    }

    let savedPair = {
      id: `pair-${Date.now()}`,
      partner_name: cleanPartnerName,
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
            partner_name: cleanPartnerName,
            partner_birth_date: partnerBirthDate,
            partner_birth_time: partnerBirthTime || null,
            partner_birth_city: partnerBirthCity?.trim() || null,
            score,
            analysis,
          })
          .select('*')
          .single();
        if (data) savedPair = data;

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