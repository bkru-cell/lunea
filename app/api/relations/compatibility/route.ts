import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';

function getSignSimple(dateStr: string): string {
  const [, mStr, dStr] = dateStr.split('-');
  const m = Number(mStr);
  const d = Number(dStr);
  if ((m === 3 && d >= 21) || (m === 4 && d <= 19)) return 'Овен';
  if ((m === 4 && d >= 20) || (m === 5 && d <= 20)) return 'Телец';
  if ((m === 5 && d >= 21) || (m === 6 && d <= 20)) return 'Близнецы';
  if ((m === 6 && d >= 21) || (m === 7 && d <= 22)) return 'Рак';
  if ((m === 7 && d >= 23) || (m === 8 && d <= 22)) return 'Лев';
  if ((m === 8 && d >= 23) || (m === 9 && d <= 22)) return 'Дева';
  if ((m === 9 && d >= 23) || (m === 10 && d <= 22)) return 'Весы';
  if ((m === 10 && d >= 23) || (m === 11 && d <= 21)) return 'Скорпион';
  if ((m === 11 && d >= 22) || (m === 12 && d <= 21)) return 'Стрелец';
  if ((m === 12 && d >= 22) || (m === 1 && d <= 19)) return 'Козерог';
  if ((m === 1 && d >= 20) || (m === 2 && d <= 18)) return 'Водолей';
  return 'Рыбы';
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

    const baseDate = userBirthDate || '1999-05-15';
    const seed = `${baseDate}:${partnerBirthDate}:${partnerName
      .trim()
      .toLowerCase()}`
      .split('')
      .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);

    const score = 68 + (seed % 27); // 68–94%
    const userSign = getSignSimple(baseDate);
    const partnerSign = getSignSimple(partnerBirthDate);

    const analysis = {
      user_sign: userSign,
      partner_sign: partnerSign,
      attraction:
        'Между вами есть живая искра и интерес к внутреннему миру друг друга — важно не подменять настоящие эмоции догадками.',
      conflict_trigger:
        'Напряжение возникает, когда один уходит в молчание или закрытость, а другой пытается сразу прояснить всё до конца.',
      closeness_tip:
        'Лучше всего работает спокойный формат «я чувствую..., мне важно...» без обвинений и ультиматумов.',
    };

    let savedPair = {
      id: `pair-${Date.now()}`,
      partner_name: partnerName.trim(),
      partner_birth_date: partnerBirthDate,
      partner_birth_time: partnerBirthTime || null,
      partner_birth_city: partnerBirthCity || null,
      score,
      analysis,
      created_at: new Date().toISOString(),
    };

    try {
      if (userId) {
        const supabase = getSupabaseAdminClient();
        const { data } = await supabase
          .from('compatibility_pairs')
          .insert({
            user_id: userId,
            partner_name: partnerName.trim(),
            partner_birth_date: partnerBirthDate,
            partner_birth_time: partnerBirthTime || null,
            partner_birth_city: partnerBirthCity?.trim() || null,
            score,
            analysis,
          })
          .select('*')
          .single();
        if (data) savedPair = data;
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
