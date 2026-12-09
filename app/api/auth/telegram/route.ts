import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { getSupabaseAdminClient } from '@/lib/supabase';

const SINGLE_ADMIN_TELEGRAM_ID = 685230653;

function verifyTelegramWebAppData(initData: string, botToken: string) {
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) return null;

  params.delete('hash');
  const dataCheckString = Array.from(params.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, val]) => `${key}=${val}`)
    .join('\n');

  const secretKey = crypto
    .createHmac('sha256', 'WebAppData')
    .update(botToken)
    .digest();

  const calculatedHash = crypto
    .createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');

  if (calculatedHash !== hash) return null;

  const userRaw = params.get('user');
  const startParam = params.get('start_param');
  return {
    user: userRaw ? JSON.parse(userRaw) : null,
    startParam,
  };
}

function generateReferralCode(telegramId: number): string {
  return `LUN${telegramId.toString(36).toUpperCase()}`;
}

function checkIsSingleAdmin(
  telegramId: number,
  hasRealTelegramInit: boolean
): boolean {
  const envAdminId = Number((process.env.ADMIN_TELEGRAM_ID || '').trim());
  const allowedAdminId = envAdminId > 0 ? envAdminId : SINGLE_ADMIN_TELEGRAM_ID;

  if (Number(telegramId) === allowedAdminId) {
    return true;
  }

  // Только для локального превью вне реального Telegram initData
  return !hasRealTelegramInit && Number(telegramId) === 999000111;
}

function buildFallbackProfile(
  tgUser: { id: number; username?: string; first_name?: string },
  isAdmin: boolean
) {
  const now = new Date().toISOString();
  return {
    user: {
      id: '00000000-0000-0000-0000-000000000001',
      telegram_id: tgUser.id,
      username: tgUser.username || 'lunea_preview',
      first_name: tgUser.first_name || 'Алина',
      display_name: tgUser.first_name || 'Алина',
      birth_date: null,
      birth_time: null,
      birth_city: null,
      main_focus: null,
      onboarding_completed: false,
      plan_code: 'free',
      subscription_expires_at: null,
      free_deep_readings_left: 1,
      paid_deep_readings_left: 0,
      companion_messages_used: 0,
      daily_requests_used: 0,
      daily_requests_reset_at: now.slice(0, 10),
      referral_code: generateReferralCode(tgUser.id),
      referred_by: null,
      referral_bonus_granted: false,
      push_morning_enabled: true,
      push_evening_enabled: true,
      is_admin: isAdmin,
      crm_notes: null,
      last_active_at: now,
      created_at: now,
    },
    memory: {
      user_id: '00000000-0000-0000-0000-000000000001',
      astro_summary: {},
      relationships_context: [],
      facts: [],
      recent_tarot: [],
      mood_history: [],
      updated_at: now,
    },
  };
}

export async function POST(req: NextRequest) {
  let tgUser: { id: number; username?: string; first_name?: string } = {
    id: 999000111,
    username: 'lunea_preview',
    first_name: 'Алина',
  };
  let hasRealTelegramInit = false;

  try {
    const body = await req.json();
    const { initData, startParam: bodyStartParam } = body || {};
    const botToken = process.env.TELEGRAM_BOT_TOKEN || '';

    let refCodeFromStart: string | null = bodyStartParam || null;

    if (initData && botToken) {
      const verified = verifyTelegramWebAppData(initData, botToken);
      if (verified?.user) {
        tgUser = verified.user;
        hasRealTelegramInit = true;
        refCodeFromStart = verified.startParam || refCodeFromStart;
      }
    }

    const isAdmin = checkIsSingleAdmin(Number(tgUser.id), hasRealTelegramInit);
    const supabase = getSupabaseAdminClient();

    const { data: existingUser, error: selectError } = await supabase
      .from('users')
      .select('*')
      .eq('telegram_id', tgUser.id)
      .maybeSingle();

    if (selectError) {
      return NextResponse.json(buildFallbackProfile(tgUser, isAdmin));
    }

    let user = existingUser;

    if (!user) {
      let referredByUserId: string | null = null;
      if (refCodeFromStart) {
        const { data: inviter } = await supabase
          .from('users')
          .select('id')
          .eq('referral_code', refCodeFromStart)
          .maybeSingle();
        if (inviter) referredByUserId = inviter.id;
      }

      const { data: createdUser, error: createError } = await supabase
        .from('users')
        .insert({
          telegram_id: tgUser.id,
          username: tgUser.username || null,
          first_name: tgUser.first_name || null,
          display_name: tgUser.first_name || null,
          referral_code: generateReferralCode(tgUser.id),
          referred_by: referredByUserId,
          is_admin: isAdmin,
        })
        .select('*')
        .single();

      if (createError) {
        return NextResponse.json(buildFallbackProfile(tgUser, isAdmin));
      }
      user = createdUser;

      await supabase.from('user_memory').upsert({
        user_id: user.id,
      });
    } else {
      const { data: updatedUser } = await supabase
        .from('users')
        .update({
          last_active_at: new Date().toISOString(),
          is_admin: isAdmin,
        })
        .eq('id', user.id)
        .select('*')
        .single();

      if (updatedUser) user = updatedUser;
    }

    const { data: memory } = await supabase
      .from('user_memory')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle();

    return NextResponse.json({ user, memory });
  } catch {
    const isAdmin = checkIsSingleAdmin(Number(tgUser.id), hasRealTelegramInit);
    return NextResponse.json(buildFallbackProfile(tgUser, isAdmin));
  }
}
