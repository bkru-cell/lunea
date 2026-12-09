import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

function isAuthorizedAdmin(req: NextRequest) {
  const allowed = (process.env.ADMIN_TELEGRAM_IDS || '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  if (allowed.length === 0) return true;
  const senderId = req.headers.get('x-telegram-id')?.trim();
  return Boolean(senderId && allowed.includes(senderId));
}

export async function POST(req: NextRequest) {
  if (!isAuthorizedAdmin(req)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const {
      user_id,
      action, // 'grant' | 'revoke'
      plan_code = 'month', // 'sos' | 'week' | 'month' | 'year'
      days = 30,
      reason = '',
    } = await req.json();

    if (!user_id || !['grant', 'revoke'].includes(action)) {
      return NextResponse.json({ error: 'Invalid request payload' }, { status: 400 });
    }

    const nextPlan = action === 'revoke' ? 'free' : plan_code;
    const nextExpiresAt =
      action === 'revoke'
        ? null
        : new Date(Date.now() + Number(days) * 86400 * 1000).toISOString();

    const { data: updatedUser, error: updateError } = await supabaseAdmin
      .from('users')
      .update({
        plan_code: nextPlan,
        subscription_expires_at: nextExpiresAt,
      })
      .eq('id', user_id)
      .select()
      .single();

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }

    await supabaseAdmin.from('orders').insert({
      user_id,
      product_code: 'crm_manual',
      amount_rub: 0,
      amount_stars: 0,
      payment_method: 'manual',
      status: 'paid',
      meta: {
        action,
        plan_code: nextPlan,
        days: action === 'grant' ? Number(days) : 0,
        reason,
        admin_telegram_id: req.headers.get('x-telegram-id') || null,
      },
    });

    return NextResponse.json({ user: updatedUser });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Subscription update failed' }, { status: 500 });
  }
}