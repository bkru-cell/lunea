import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';
import {
  getCardOfTheDay,
  getDailyAstroBackground,
} from '@/lib/tarot-and-daily';

export const dynamic = 'force-dynamic';

export async function GET() {
  const today = new Date().toISOString().slice(0, 10);
  const astro = await getDailyAstroBackground(today);
  return NextResponse.json(
    {
      date: today,
      astro,
      card: getCardOfTheDay(today),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { userId, mood, cardName, saveCard } = body || {};
    const today = new Date().toISOString().slice(0, 10);

    try {
      const supabase = getSupabaseAdminClient();

      if (userId && (mood || saveCard)) {
        const { data: currentMem } = await supabase
          .from('user_memory')
          .select('*')
          .eq('user_id', userId)
          .maybeSingle();

        const prevMoods = Array.isArray(currentMem?.mood_history)
          ? currentMem.mood_history
          : [];
        const nextMoods = mood
          ? [
              ...prevMoods.filter((m: { date?: string }) => m.date !== today),
              { date: today, mood },
            ].slice(-30)
          : prevMoods;

        const prevTarot = Array.isArray(currentMem?.recent_tarot)
          ? currentMem.recent_tarot
          : [];
        const nextTarot =
          saveCard && cardName
            ? [
                { card_name: cardName, spread: 'daily_card', date: today },
                ...prevTarot,
              ].slice(0, 15)
            : prevTarot;

        await supabase.from('user_memory').upsert({
          user_id: userId,
          mood_history: nextMoods,
          recent_tarot: nextTarot,
        });

        if (saveCard && cardName) {
          await supabase.from('readings').insert({
            user_id: userId,
            type: 'daily_card',
            user_note: mood ? `Настроение: ${mood}` : null,
            ai_result: { card_name: cardName, date: today },
          });
        }
      }
    } catch {
      // В режиме предпросмотра без внешней сети продолжаем без сбоя
    }

    return NextResponse.json({ ok: true, date: today, mood: mood || null });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Daily error' },
      { status: 500 }
    );
  }
}