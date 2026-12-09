import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';
import { TAROT_DECK } from '@/lib/tarot-and-daily';

export type SpreadKey =
  | 'between_us'
  | 'his_motives'
  | 'choice_ahead'
  | 'daily_advice';

const SPREAD_TITLES: Record<SpreadKey, string> = {
  between_us: 'Что между нами сейчас',
  his_motives: 'Его истинные мотивы и чувства',
  choice_ahead: 'Выбор / что дальше',
  daily_advice: 'Совет дня от карт',
};

function pickCards(count: number, seedStr: string) {
  const seed = seedStr.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const pool = [...TAROT_DECK];
  const chosen = [];

  for (let i = 0; i < count && pool.length > 0; i++) {
    const idx =
      (seed + i * 3 + Math.floor(Math.random() * pool.length)) % pool.length;
    chosen.push(pool.splice(idx, 1)[0]);
  }
  return chosen;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      userId,
      spreadKey = 'between_us',
      question = '',
      userName = 'подруга',
    } = body || {};

    const key: SpreadKey =
      spreadKey in SPREAD_TITLES ? spreadKey : 'between_us';
    const cardCount = key === 'daily_advice' ? 1 : 3;
    const cards = pickCards(
      cardCount,
      `${userId || ''}:${key}:${question}:${Date.now()}`
    );

    const positions =
      key === 'between_us'
        ? ['Твоя энергия', 'Его энергия', 'Точка напряжения и шанс']
        : key === 'his_motives'
        ? ['Что видно снаружи', 'Что скрыто внутри', 'Куда это ведёт']
        : key === 'choice_ahead'
        ? [
            'Путь спокойствия и ясности',
            'Путь эмоций и риска',
            'Главный ориентир',
          ]
        : ['Главный ключ дня'];

    const drawn = cards.map((c, index) => ({
      position: positions[index] || `Карта ${index + 1}`,
      id: c.id,
      name: c.name,
      arcana: c.arcana,
      meaning: c.uprightMeaning,
      loveHint: c.loveHint,
      advice: c.dailyAdvice,
    }));

    const synthesis = `${userName}, в раскладе «${
      SPREAD_TITLES[key]
    }» ведущая карта — «${drawn[0].name}». ${drawn[0].loveHint} ${
      question.trim()
        ? `По твоему вопросу («${question.trim()}») важнее всего не торопить события и слушать, как откликается твоё тело.`
        : ''
    }`.trim();

    try {
      if (userId) {
        const supabase = getSupabaseAdminClient();
        await supabase.from('readings').insert({
          user_id: userId,
          type: 'tarot',
          user_note: question.trim() || SPREAD_TITLES[key],
          ai_result: { spread_key: key, cards: drawn, synthesis },
        });

        const { data: mem } = await supabase
          .from('user_memory')
          .select('*')
          .eq('user_id', userId)
          .maybeSingle();

        const prevTarot = Array.isArray(mem?.recent_tarot)
          ? mem.recent_tarot
          : [];
        const newEntries = drawn.map((d) => ({
          card_name: d.name,
          spread: key,
          date: new Date().toISOString().slice(0, 10),
        }));

        await supabase.from('user_memory').upsert({
          user_id: userId,
          recent_tarot: [...newEntries, ...prevTarot].slice(0, 15),
        });
      }
    } catch {
      // В режиме предпросмотра без внешней сети не прерываем ответ
    }

    return NextResponse.json({
      spreadTitle: SPREAD_TITLES[key],
      cards: drawn,
      synthesis,
    });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Tarot error' },
      { status: 500 }
    );
  }
}
