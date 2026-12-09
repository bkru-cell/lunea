import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';
import { canRunDeepAnalysis } from '@/lib/tarot-and-daily';
import { UserProfile } from '@/types/lunea';

function buildCarefulFallbackAnalysis(userNote: string, displayName: string) {
  const cleanNote = userNote.trim();
  return {
    support: `${displayName}, я рядом. Когда переписка оставляет подвешенное ощущение или сухой тон, естественно начать прокручивать её снова и искать скрытые знаки.`,
    what_is_happening: cleanNote
      ? `Судя по твоему контексту («${cleanNote}») и загруженному скриншоту, темп или теплота в диалоге сейчас не совпадают с твоими ожиданиями. Либо человек загружен и отвечает формально/с задержкой, либо сам бережёт дистанцию и не готов к открытому разговору.`
      : `По загруженному скриншоту видно, что инициатива и эмоциональная вовлечённость распределены неравномерно: ответ звучит сдержанно или оставляет недосказанность. Это может быть связано как с занятостью и усталостью собеседника, так и с его нежеланием брать на себя ясность прямо сейчас.`,
    what_to_notice:
      'Обрати внимание не на отдельные слова, а на то, как ты чувствуешь себя после прочтения: появляется ли у тебя спокойная ясность или хочется срочно «заслужить» более тёплый ответ.',
    replies: {
      soft: 'Привет! Поймала себя на мысли, что хочется тепла — как у тебя проходит день? Буду рада поболтать, когда освободишься.',
      boundaries:
        'Спасибо за ответ. Мне сейчас важна ясность и спокойный ритм общения, поэтому давай вернёмся к этому, когда будет настроение поговорить открыто.',
      flirt:
        'Ну всё, интригуешь 😄 Рассказывай, что там у тебя за загадочный режим сегодня?',
    },
  };
}

function cleanBase64(raw: string): string {
  return raw.replace(/^data:[^;]+;base64,/, '').trim();
}

export async function GET(req: NextRequest) {
  const userId = req.nextUrl.searchParams.get('userId');
  if (!userId) {
    return NextResponse.json({ history: [] });
  }

  try {
    const supabase = getSupabaseAdminClient();
    const { data, error } = await supabase
      .from('readings')
      .select('id, user_note, ai_result, created_at')
      .eq('user_id', userId)
      .eq('type', 'screenshot')
      .order('created_at', { ascending: false })
      .limit(15);

    if (error) throw error;
    return NextResponse.json({ history: data || [] });
  } catch {
    return NextResponse.json({ history: [] });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { userId, user, fileName, mimeType, base64Data, userNote } =
      body || {};

    if (!userId && !user) {
      return NextResponse.json(
        { error: 'Не найден профиль пользователя' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdminClient();
    let currentUser: UserProfile | null = user || null;
    let userMemory: Record<string, any> | null = null;

    try {
      const [{ data: dbUser }, { data: dbMem }] = await Promise.all([
        supabase.from('users').select('*').eq('id', userId).maybeSingle(),
        supabase
          .from('user_memory')
          .select('*')
          .eq('user_id', userId)
          .maybeSingle(),
      ]);
      if (dbUser) currentUser = dbUser;
      if (dbMem) userMemory = dbMem;
    } catch {
      // Используем переданный профиль
    }

    if (!currentUser) {
      return NextResponse.json(
        { error: 'Пользователь не найден' },
        { status: 404 }
      );
    }

    const access = canRunDeepAnalysis(currentUser);
    if (!access.allowed) {
      return NextResponse.json(
        {
          error: 'PAYWALL_REQUIRED',
          message: 'Бесплатный разбор уже использован',
        },
        { status: 402 }
      );
    }

    const displayName =
      currentUser.display_name || currentUser.first_name || 'подруга';
    let analysis = buildCarefulFallbackAnalysis(userNote || '', displayName);
    let usedAi = false;
    let aiDebug = '';

    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    if (!geminiKey) {
      aiDebug = 'На Vercel не задан GEMINI_API_KEY';
    } else if (!base64Data) {
      aiDebug = 'Скриншот не передан (работает тестовый режим без фото)';
    } else {
      try {
        const astroText = userMemory?.astro_summary?.summary_text || '';
        const facts = Array.isArray(userMemory?.facts)
          ? userMemory.facts.slice(-5).join('; ')
          : '';
        const relContext = Array.isArray(userMemory?.relationships_context)
          ? userMemory.relationships_context
              .slice(-3)
              .map((r: any) => (typeof r === 'string' ? r : r?.summary || ''))
              .filter(Boolean)
              .join('; ')
          : '';

        const promptText = [
          'СЛОЙ 1 — ЯДРО ЛИЧНОСТИ:',
          'Ты LUNÉA — мудрая, тёплая, внимательная подруга с глубоким пониманием психологии отношений. Общайся на «ты», живым русским языком, без канцелярита, без фраз «как ИИ», без навешивания диагнозов («нарцисс», «абьюзер») и без резких директив («бросай его»).',
          '',
          'СЛОЙ 2 — ДИНАМИЧЕСКАЯ ПАМЯТЬ О ПОЛЬЗОВАТЕЛЕ:',
          `Имя: ${displayName}.`,
          astroText ? `Астро-профиль: ${astroText}.` : '',
          relContext ? `Прошлый контекст отношений: ${relContext}.` : '',
          facts ? `Недавние факты из диалогов: ${facts}.` : '',
          `Комментарий девушки к этому скриншоту: ${userNote || 'не указан'}.`,
          '',
          'СЛОЙ 3 — ГЛУБОКИЙ РАЗБОР СКРИНШОТА ПЕРЕПИСКИ:',
          'Внимательно прочитай КАЖДОЕ сообщение на прикреплённом скриншоте (кто что написал, время, тон, эмодзи, паузы).',
          'Обязательно опирайся на реальные фразы со скриншота, цитируй ключевые моменты, не пиши общих шаблонов.',
          'Сделай разбор глубоким и развёрнутым. Верни ТОЛЬКО валидный JSON со строго 4 полями:',
          '{"support":"3–4 тёплых, живых предложения поддержки с опорой на её чувства в этой конкретной переписке","what_is_happening":"подробный разбор переписки на 5–7 предложений: процитируй конкретные фразы собеседника и девушки со скриншота, разбери скрытую динамику, интонацию, инициативу и почему диалог пошёл именно так","what_to_notice":"3–4 предложения: главный психологический нюанс, точка риска или скрытый сигнал, который легко пропустить на эмоциях","replies":{"soft":"естественный мягкий и тёплый ответ под эту конкретную переписку (1–3 предложения)","boundaries":"спокойный, уверенный ответ с личными границами без агрессии (1–3 предложения)","flirt":"лёгкий игривый ответ, который мягко снимает напряжение (1–2 предложения)"}}',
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
              contents: [
                {
                  parts: [
                    { text: promptText },
                    {
                      inlineData: {
                        mimeType: mimeType || 'image/jpeg',
                        data: cleanBase64(String(base64Data)),
                      },
                    },
                  ],
                },
              ],
              generationConfig: {
                temperature: 0.75,
                maxOutputTokens: 2048,
                responseMimeType: 'application/json',
              },
            }),
          }
        );

        if (aiRes.ok) {
          const aiJson = await aiRes.json();
          const rawText =
            aiJson?.candidates?.[0]?.content?.parts?.[0]?.text || '';
          const jsonMatch = rawText.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]);
            if (
              parsed.support &&
              parsed.what_is_happening &&
              parsed.what_to_notice &&
              parsed.replies?.soft &&
              parsed.replies?.boundaries &&
              parsed.replies?.flirt
            ) {
              analysis = parsed;
              usedAi = true;
            } else {
              aiDebug = 'Gemini вернул неполный JSON';
            }
          } else {
            aiDebug = 'Gemini не вернул JSON';
          }
        } else {
          const errBody = await aiRes.text().catch(() => '');
          aiDebug = `Gemini API ${aiRes.status}: ${errBody.slice(0, 120)}`;
        }
      } catch (e: unknown) {
        aiDebug = e instanceof Error ? e.message : 'Ошибка запроса к Gemini';
      }
    }

    let updatedUser: UserProfile = { ...currentUser };
    if (access.source === 'free_gift') {
      updatedUser.free_deep_readings_left = Math.max(
        0,
        currentUser.free_deep_readings_left - 1
      );
    } else if (access.source === 'paid_credits') {
      updatedUser.paid_deep_readings_left = Math.max(
        0,
        currentUser.paid_deep_readings_left - 1
      );
    }

    let savedReadingId: string | null = null;
    try {
      if (access.source === 'free_gift' || access.source === 'paid_credits') {
        const { data: savedUser } = await supabase
          .from('users')
          .update({
            free_deep_readings_left: updatedUser.free_deep_readings_left,
            paid_deep_readings_left: updatedUser.paid_deep_readings_left,
          })
          .eq('id', currentUser.id)
          .select('*')
          .single();
        if (savedUser) updatedUser = savedUser;
      }

      const { data: insertedReading } = await supabase
        .from('readings')
        .insert({
          user_id: currentUser.id,
          type: 'screenshot',
          user_note: userNote || null,
          input_payload: { fileName: fileName || 'screenshot.jpg', usedAi },
          ai_result: analysis,
          is_free_gift: access.source === 'free_gift',
        })
        .select('id, user_note, ai_result, created_at')
        .single();

      if (insertedReading) savedReadingId = insertedReading.id;

      const prevRel = Array.isArray(userMemory?.relationships_context)
        ? userMemory.relationships_context
        : [];
      const summaryEntry = `Разбор переписки (${new Date()
        .toISOString()
        .slice(0, 10)}): ${analysis.what_is_happening.slice(0, 180)}`;

      await supabase.from('user_memory').upsert({
        user_id: currentUser.id,
        astro_summary: userMemory?.astro_summary || {},
        facts: userMemory?.facts || [],
        recent_tarot: userMemory?.recent_tarot || [],
        mood_history: userMemory?.mood_history || [],
        relationships_context: [...prevRel, summaryEntry].slice(-10),
        updated_at: new Date().toISOString(),
      });
    } catch {
      // В локальном режиме обновляем состояние на клиенте
    }

    return NextResponse.json({
      analysis,
      user: updatedUser,
      usedAi,
      aiDebug,
      readingId: savedReadingId,
    });
  } catch (error: unknown) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : 'Screenshot analysis error',
      },
      { status: 500 }
    );
  }
}