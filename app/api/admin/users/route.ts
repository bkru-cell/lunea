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

export async function GET(req: NextRequest) {
  if (!isAuthorizedAdmin(req)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const search = (searchParams.get('search') || '').trim().replace(/^@/, '');
  const filter = searchParams.get('filter') || 'all'; // all | paid | free

  let q = supabaseAdmin
    .from('users')
    .select(
      `
      id,
      telegram_id,
      username,
      first_name,
      display_name,
      plan_code,
      subscription_expires_at,
      free_deep_readings_left,
      paid_deep_readings_left,
      companion_messages_used,
      crm_notes,
      last_active_at,
      created_at
    `
    )
    .order('last_active_at', { ascending: false })
    .limit(200);

  if (filter === 'paid') q = q.neq('plan_code', 'free');
  if (filter === 'free') q = q.eq('plan_code', 'free');

  if (search) {
    if (/^\d+$/.test(search)) {
      q = q.eq('telegram_id', Number(search));
    } else {
      q = q.or(
        `username.ilike.%${search}%,first_name.ilike.%${search}%,display_name.ilike.%${search}%`
      );
    }
  }

  const { data, error } = await q;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const clients = (data || []).map((row) => ({
    ...row,
    tg_handle: row.username ? `@${row.username}` : null,
    tg_link: row.username
      ? `https://t.me/${row.username}`
      : `tg://user?id=${row.telegram_id}`,
  }));

  return NextResponse.json({ clients });
}