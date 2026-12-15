import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';

function getZodiacSign(birthDate: string): string {
  const [, monthStr, dayStr] = birthDate.split('-');
  const month = Number(monthStr);
  const day = Number(dayStr);

  if ((month === 3 && day >= 21) || (month === 4 && day <= 19))
    return 'Овен ♈';
  if ((month === 4 && day >= 20) || (month === 5 && day <= 20))
    return 'Телец ♉';
  if ((month === 5 && day >= 21) || (month === 6 && day <= 20))
    return 'Близнецы ♊';
  if ((month === 6 && day >= 21) || (month === 7 && day <= 22)) return 'Рак ♋';
  if ((month === 7 && day >= 23) || (month === 8 && day <= 22)) return 'Лев ♌';
  if ((month === 8 && day >= 23) || (month === 9 && day <= 22))
    return 'Дева ♍';
  if ((month === 9 && day >= 23) || (month === 10 && day <= 22))
    return 'Весы ♎';
  if ((month === 10 && day >= 23) || (month === 11 && day <= 21))
    return 'Скорпион ♏';
  if ((month === 11 && day >= 22) || (month === 12 && day <= 21))
    return 'Стрелец ♐';
  if ((month === 12 && day >= 22) || (month === 1 && day <= 19))
    return 'Козерог ♑';
  if ((month === 1 && day >= 20) || (month === 2 && day <= 18))
    return 'Водолей ♒';
  return 'Рыбы ♓';
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { userId, displayName, birthDate, birthTime, birthCity, mainFocus } =
    body;

  if (!userId || !displayName || !birthDate || !mainFocus) {
    return NextResponse.json(
      { error: 'Заполни имя, дату рождения и главный запрос' },
      { status: 400 }
    );
  }

  const sunSign = getZodiacSign(birthDate);
  const astroSummary = {
    sun: sunSign,
    summary_text: `Солнце: ${sunSign}${
      birthCity ? `, место рождения: ${birthCity}` : ''
    }`,
  };

  try {
    const supabase = getSupabaseAdminClient();

    const { data: existingUser } = await supabase
      .from('users')
      .select('onboarding_completed, free_deep_readings_left')
      .eq('id', userId)
      .maybeSingle();

    const updatePayload: Record<string, unknown> = {
      display_name: displayName.trim(),
      birth_date: birthDate,
      birth_time: birthTime || null,
      birth_city: birthCity?.trim() || null,
      main_focus: mainFocus,
      onboarding_completed: true,
    };

    if (!existingUser?.onboarding_completed) {
      updatePayload.free_deep_readings_left = Math.max(
        3,
        Number(existingUser?.free_deep_readings_left ?? 3)
      );
    }

    const { data: user, error } = await supabase
      .from('users')
      .update(updatePayload)
      .eq('id', userId)
      .select('*')
      .single();

    if (error) throw error;

    const { data: memory } = await supabase
      .from('user_memory')
      .upsert({
        user_id: userId,
        astro_summary: astroSummary,
      })
      .select('*')
      .single();

    return NextResponse.json({ user, memory });
  } catch {
    const now = new Date().toISOString();
    return NextResponse.json({
      user: {
        id: userId,
        telegram_id: 999000111,
        username: 'lunea_preview',
        first_name: displayName.trim(),
        display_name: displayName.trim(),
        birth_date: birthDate,
        birth_time: birthTime || null,
        birth_city: birthCity?.trim() || null,
        main_focus: mainFocus,
        onboarding_completed: true,
        plan_code: 'free',
        subscription_expires_at: null,
        free_deep_readings_left: 3,
        paid_deep_readings_left: 0,
        companion_messages_used: 0,
        daily_requests_used: 0,
        daily_requests_reset_at: now.slice(0, 10),
        referral_code: 'LUNPREVIEW',
        referred_by: null,
        referral_bonus_granted: false,
        push_morning_enabled: true,
        push_evening_enabled: true,
        is_admin: true,
        crm_notes: null,
        last_active_at: now,
        created_at: now,
      },
      memory: {
        user_id: userId,
        astro_summary: astroSummary,
        relationships_context: [],
        facts: [],
        recent_tarot: [],
        mood_history: [],
        updated_at: now,
      },
    });
  }
}
