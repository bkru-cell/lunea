import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { getSupabaseAdminClient } from '@/lib/supabase';

const DEFAULT_ADMIN_TELEGRAM_ID = 685230653;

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
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `LUN${telegramId.toString(36).toUpperCase()}${suffix}`;
}

function checkIsAdmin(telegramId: number, hasRealTelegramInit: boolean): boolean {
  const rawList = (
    process.env.ADMIN_TELEGRAM_IDS ||
    process.env.ADMIN_TELEGRAM_ID ||
    String(DEFAULT_ADMIN_TELEGRAM_ID)
  )
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n) && n > 0);

  if (rawList.includes(Number(telegramId))) {
    return true;
  }

  return !hasRealTelegramInit && Number(telegramId) === 999000111;
}

function buildFallbackProfile(
  tgUser: { id: number; username?: string; first_name?: string },
  isAdmin: boolean,
  dbError?: string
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
      free_deep_readings_left: 3,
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
    ...(dbError ? { db_error: dbError } : {}),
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
    const { initData, startParam: bodyStartParam, user: directUser } = body || {};
    const botToken = process.env.TELEGRAM_BOT_TOKEN || '';

    let refCodeFromStart: string | null = bodyStartParam || null;

    if (initData && botToken) {
      const verified = verifyTelegramWebAppData(initData, botToken);
      if (verified?.user?.id) {
        tgUser = verified.user;
        hasRealTelegramInit = true;
        refCodeFromStart = verified.startParam || refCodeFromStart;
      }
    } else if (directUser?.id) {
      tgUser = directUser;
    }

    const telegramId = Number(tgUser.id);
    const cleanUsername = tgUser.username
      ? String(tgUser.username).replace(/^@/, '')
      : null;
    const isAdmin = checkIsAdmin(telegramId, hasRealTelegramInit);

    const supabase = getSupabaseAdminClient();

    const { data: existingUser, error: selectError } = await supabase
      .from('users')
      .select('*')
      .eq('telegram_id', telegramId)
      .maybeSingle();

    if (selectError) {
      return NextResponse.json(
        buildFallbackProfile(tgUser, isAdmin, selectError.message)
      );
    }

    let user = existingUser;

    if (!user) {
      let referredByUserId: string | null = null;
      let inviterCurrentFree = 0;

      if (refCodeFromStart) {
        const { data: inviter } = await supabase
          .from('users')
          .select('id, telegram_id, free_deep_readings_left')
          .eq('referral_code', refCodeFromStart)
          .maybeSingle();
        if (inviter && Number(inviter.telegram_id) !== telegramId) {
          referredByUserId = inviter.id;
          inviterCurrentFree = Number(inviter.free_deep_readings_left || 0);
        }
      }

      const startingFreeReadings = referredByUserId ? 5 : 3;

      const { data: createdUser, error: createError } = await supabase
        .from('users')
        .insert({
          telegram_id: telegramId,
          username: cleanUsername,
          first_name: tgUser.first_name || null,
          display_name: tgUser.first_name || null,
          free_deep_readings_left: startingFreeReadings,
          referral_code: generateReferralCode(telegramId),
          referred_by: referredByUserId,
          referral_bonus_granted: Boolean(referredByUserId),
          is_admin: isAdmin,
        })
        .select('*')
        .single();

      if (createError) {
        return NextResponse.json(
          buildFallbackProfile(tgUser, isAdmin, createError.message)
        );
      }
      user = createdUser;

      if (referredByUserId) {
        const { data: updatedInviter } = await supabase
          .from('users')
          .update({
            free_deep_readings_left: inviterCurrentFree + 2,
          })
          .eq('id', referredByUserId)
          .select('telegram_id')
          .maybeSingle();

        const botToken = process.env.TELEGRAM_BOT_TOKEN;
        if (botToken && updatedInviter?.telegram_id) {
          const friendName = tgUser.first_name ? ` (${tgUser.first_name})` : '';
          await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chat_id: updatedInviter.telegram_id,
              text: `✨ Твоя подруга${friendName} зашла в LUNÉA по твоей ссылке!\n\nТебе начислено +2 глубоких разбора 🎁`,
              reply_markup: {
                inline_keyboard: [
                  [
                    {
                      text: '🌙 Открыть LUNÉA',
                      url: 'https://t.me/BatLuneabot?startapp=ref_bonus',
                    },
                  ],
                ],
              },
            }),
          }).catch(() => {});
        }
      }

      await supabase
        .from('user_memory')
        .upsert({ user_id: user.id }, { onConflict: 'user_id', ignoreDuplicates: true });
    } else {
      let nextPlanCode = user.plan_code;
      let nextExpiresAt = user.subscription_expires_at;

      if (
        nextExpiresAt &&
        new Date(nextExpiresAt).getTime() <= Date.now() &&
        nextPlanCode !== 'free'
      ) {
        nextPlanCode = 'free';
        nextExpiresAt = null;
      }

      const { data: updatedUser, error: updateError } = await supabase
        .from('users')
        .update({
          username: cleanUsername ?? user.username,
          first_name: tgUser.first_name ?? user.first_name,
          plan_code: nextPlanCode,
          subscription_expires_at: nextExpiresAt,
          last_active_at: new Date().toISOString(),
          is_admin: isAdmin,
        })
        .eq('id', user.id)
        .select('*')
        .single();

      if (!updateError && updatedUser) {
        user = updatedUser;
      }
    }

    const { data: memory } = await supabase
      .from('user_memory')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle();

    return NextResponse.json({ user, memory });
  } catch (err: any) {
    const isAdmin = checkIsAdmin(Number(tgUser.id), hasRealTelegramInit);
    return NextResponse.json(
      buildFallbackProfile(tgUser, isAdmin, err?.message || 'Auth route error')
    );
  }
}