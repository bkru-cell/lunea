import { fetchGeminiWithFallback } from '@/lib/gemini';
export const maxDuration = 60;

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
    const { userId, user, fileName, mimeType, base64Data, images, userNote } =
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

    // Собираем массив картинок (до 5 штук) — поддерживаем и новый массив images, и старый base64Data
    const imageList: Array<{ mimeType: string; data: string }> = [];
    if (Array.isArray(images) && images.length > 0) {
      for (const img of images.slice(0, 5)) {
        if (img?.base64Data) {
          imageList.push({
            mimeType: img.mimeType || 'image/jpeg',
            data: cleanBase64(String(img.base64Data)),
          });
        }
      }
    } else if (base64Data) {
      imageList.push({
        mimeType: mimeType || 'image/jpeg',
        data: cleanBase64(String(base64Data)),
      });
    }

    const displayName =
      currentUser.display_name || currentUser.first_name || 'подруга';
    let analysis = buildCarefulFallbackAnalysis(userNote || '', displayName);
    let usedAi = false;
    let aiDebug = '';

    const geminiKey = process.env.GEMINI_API_KEY?.trim();
    if (!geminiKey) {
      aiDebug = 'На Vercel не задан GEMINI_API_KEY';
    } else if (imageList.length === 0) {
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
          `Комментарий девушки к этой переписке: ${userNote || 'не указан'}.`,
          '',
          'СЛОЙ 3 — МАКСИМАЛЬНО ГЛУБОКИЙ РАЗБОР СКРИНШОТОВ ПЕРЕПИСКИ:',
          imageList.length > 1
            ? `Прикреплено ${imageList.length} скриншота(ов) ОДНОЙ переписки в хронологическом порядке (от 1-го к последнему). Внимательно проследи всю линию диалога от начала до самого последнего сообщения.`
            : 'Внимательно прочитай КАЖДОЕ сообщение на скриншоте сверху вниз.',
          'ПРАВИЛА ВНИМАТЕЛЬНОГО ЧТЕНИЯ СКРИНА:',
          '- Чётко различай сообщения пользователя (обычно справа) и собеседника (обычно слева), не путай, кто какую фразу сказал.',
          '- Обращай внимание на детали: время отправки и паузы между сообщениями, длину ответов, пунктуацию, точки/смайлы, игнорирование вопросов, смену темы, резкую смену тона.',
          '- Обязательно процитируй 2–4 реальные ключевые фразы со скриншотов в кавычках и объясни их подтекст.',
          '- Не пиши общих фраз, которые подошли бы к любой переписке. Каждый абзац должен опираться на конкретику с картинки.',
          'Заполни все 4 поля JSON глубоко и структурированно:',
          '- support: 3–4 тёплых, живых предложения поддержки именно под её состояние в этом диалоге.',
          '- what_is_happening: глубокий разбор на 2–3 абзаца (через \\n\\n, всего 7–10 предложений): разбор динамики и баланса инициативы, конкретные цитаты со скрина, что стоит за интонацией и паузами собеседника, где произошёл переломный момент.',
          '- what_to_notice: 3–5 предложений — скрытый сигнал, паттерн общения или тонкий психологический нюанс (зелёные и жёлтые/красные флаги без ярлыков), который легко не заметить на эмоциях.',
          '- replies: 3 максимально естественных варианта ответа, которые логично продолжают именно ПОСЛЕДНЕЕ сообщение на скриншоте (soft, boundaries, flirt).',
        ]
          .filter(Boolean)
          .join('\n');

        const parts = [
          { text: promptText },
          ...imageList.map((img) => ({
            inlineData: {
              mimeType: img.mimeType,
              data: img.data,
            },
          })),
        ];

        const aiRes = await fetchGeminiWithFallback(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
            geminiKey
          )}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts }],
              generationConfig: {
                temperature: 0.75,
                maxOutputTokens: 6144,
                responseMimeType: 'application/json',
                responseSchema: {
                  type: 'OBJECT',
                  properties: {
                    support: { type: 'STRING' },
                    what_is_happening: { type: 'STRING' },
                    what_to_notice: { type: 'STRING' },
                    replies: {
                      type: 'OBJECT',
                      properties: {
                        soft: { type: 'STRING' },
                        boundaries: { type: 'STRING' },
                        flirt: { type: 'STRING' },
                      },
                      required: ['soft', 'boundaries', 'flirt'],
                    },
                  },
                  required: [
                    'support',
                    'what_is_happening',
                    'what_to_notice',
                    'replies',
                  ],
                },
              },
            }),
          }
        );

        if (aiRes.ok) {
          const aiJson = await aiRes.json();
          const candidate = aiJson?.candidates?.[0];
          const resParts = Array.isArray(candidate?.content?.parts)
            ? candidate.content.parts
            : [];
          const rawText = resParts
            .filter((p: any) => !p?.thought && typeof p?.text === 'string')
            .map((p: any) => p.text)
            .join('\n')
            .trim();

          const jsonMatch = rawText.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            try {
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
            } catch {
              aiDebug = `Ошибка парсинга JSON (${candidate?.finishReason || 'unknown'})`;
            }
          } else {
            aiDebug = `Gemini не вернул JSON (finishReason: ${
              candidate?.finishReason || 'empty'
            })`;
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
          input_payload: {
            fileName: fileName || `${imageList.length}_screenshots.jpg`,
            count: imageList.length,
            usedAi,
          },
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