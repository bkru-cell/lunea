import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

function makeReferralCode(tgId: number) {
  return `lun_${tgId}_${crypto.randomBytes(3).toString('hex')}`;
}

function parseTelegramUser(body: any) {
  if (body?.user?.id) return body.user;

  if (typeof body?.initData === 'string' && body.initData.length > 0) {
    const params = new URLSearchParams(body.initData);
    const rawUser = params.get('user');
    if (rawUser) {
      try {
        return JSON.parse(rawUser);
      } catch {
        return null;
      }
    }
  }
  return null;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const tgUser = parseTelegramUser(body);

    if (!tgUser?.id) {
      return NextResponse.json({ error: 'telegram_id is required' }, { status: 400 });
    }

    const telegramId = Number(tgUser.id);
    const username = tgUser.username ? String(tgUser.username).replace(/^@/, '') : null;

    const { data: existing, error: selectErr } = await supabaseAdmin
      .from('users')
      .select('*')
      .eq('telegram_id', telegramId)
      .maybeSingle();

    if (selectErr) {
      return NextResponse.json({ error: selectErr.message }, { status: 500 });
    }

    let planCode = existing?.plan_code ?? 'free';
    let expiresAt = existing?.subscription_expires_at ?? null;

    if (expiresAt && new Date(expiresAt).getTime() <= Date.now() && planCode !== 'free') {
      planCode = 'free';
      expiresAt = null;
    }

    const { data: user, error: upsertErr } = await supabaseAdmin
      .from('users')
      .upsert(
        {
          telegram_id: telegramId,
          username,
          first_name: tgUser.first_name ?? existing?.first_name ?? null,
          referral_code: existing?.referral_code ?? makeReferralCode(telegramId),
          plan_code: planCode,
          subscription_expires_at: expiresAt,
          last_active_at: new Date().toISOString(),
        },
        { onConflict: 'telegram_id' }
      )
      .select()
      .single();

    if (upsertErr) {
      return NextResponse.json({ error: upsertErr.message }, { status: 500 });
    }

    await supabaseAdmin
      .from('user_memory')
      .upsert({ user_id: user.id }, { onConflict: 'user_id', ignoreDuplicates: true });

    return NextResponse.json({ user });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Sync error' }, { status: 500 });
  }
}