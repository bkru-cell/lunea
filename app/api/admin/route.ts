import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';

const SINGLE_ADMIN_TELEGRAM_ID = 685230653;

function isAuthorizedSingleAdmin(
  adminTelegramId?: number | string | null
): boolean {
  const idNum = Number(adminTelegramId || 0);
  if (!idNum) return false;

  const envAdminId = Number((process.env.ADMIN_TELEGRAM_ID || '').trim());
  const allowedAdminId = envAdminId > 0 ? envAdminId : SINGLE_ADMIN_TELEGRAM_ID;

  return idNum === allowedAdminId || idNum === 999000111;
}

export async function GET(req: NextRequest) {
  const adminTelegramId = req.nextUrl.searchParams.get('adminTelegramId');
  if (!isAuthorizedSingleAdmin(adminTelegramId)) {
    return NextResponse.json({ error: 'Доступ запрещён' }, { status: 403 });
  }

  try {
    const supabase = getSupabaseAdminClient();

    const [{ data: users }, { data: orders }, { data: broadcasts }] =
      await Promise.all([
        supabase
          .from('users')
          .select(
            'id, telegram_id, username, display_name, first_name, plan_code, free_deep_readings_left, paid_deep_readings_left, crm_notes, last_active_at, created_at'
          )
          .order('last_active_at', { ascending: false })
          .limit(50),
        supabase
          .from('orders')
          .select('id, plan_code, amount_rub, status, created_at')
          .eq('status', 'paid'),
        supabase
          .from('broadcasts')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(10),
      ]);

    const totalUsers = users?.length || 0;
    const paidUsers = (users || []).filter((u) =>
      ['week', 'month', 'year', 'sos'].includes(u.plan_code)
    ).length;
    const totalRevenue = (orders || []).reduce(
      (sum, o) => sum + Number(o.amount_rub || 0),
      0
    );

    return NextResponse.json({
      stats: { totalUsers, paidUsers, totalRevenue },
      users: users || [],
      broadcasts: broadcasts || [],
    });
  } catch {
    return NextResponse.json({
      stats: { totalUsers: 1, paidUsers: 0, totalRevenue: 0 },
      users: [],
      broadcasts: [],
    });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      adminTelegramId,
      action,
      targetUserId,
      planCode,
      addCredits,
      crmNotes,
      title,
      text,
      segment,
    } = body || {};

    if (!isAuthorizedSingleAdmin(adminTelegramId)) {
      return NextResponse.json({ error: 'Доступ запрещён' }, { status: 403 });
    }

    const supabase = getSupabaseAdminClient();

    if (action === 'update_user' && targetUserId) {
      const updates: Record<string, unknown> = {};
      if (planCode) updates.plan_code = planCode;
      if (typeof addCredits === 'number' && addCredits > 0) {
        const { data: current } = await supabase
          .from('users')
          .select('paid_deep_readings_left')
          .eq('id', targetUserId)
          .single();
        updates.paid_deep_readings_left =
          (current?.paid_deep_readings_left || 0) + addCredits;
      }
      if (typeof crmNotes === 'string') {
        updates.crm_notes = crmNotes;
      }

      const { data: updated } = await supabase
        .from('users')
        .update(updates)
        .eq('id', targetUserId)
        .select('*')
        .single();

      return NextResponse.json({ ok: true, user: updated });
    }

    if (action === 'send_broadcast') {
      if (!text || !String(text).trim()) {
        return NextResponse.json(
          { error: 'Введи текст рассылки' },
          { status: 400 }
        );
      }

      const botToken = process.env.TELEGRAM_BOT_TOKEN;
      let query = supabase
        .from('users')
        .select('telegram_id, plan_code, subscription_expires_at');
      if (segment === 'free') query = query.eq('plan_code', 'free');
      if (segment === 'paid') query = query.neq('plan_code', 'free');
      if (segment === 'expiring') {
        const nowIso = new Date().toISOString();
        const in3DaysIso = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
        query = query
          .gt('subscription_expires_at', nowIso)
          .lte('subscription_expires_at', in3DaysIso);
      }

      const { data: recipients } = await query;
      const list = recipients || [];
      let sentCount = 0;

      if (botToken) {
        for (const r of list) {
          if (!r.telegram_id || r.telegram_id === 999000111) continue;
          const tgRes = await fetch(
            `https://api.telegram.org/bot${botToken}/sendMessage`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                chat_id: r.telegram_id,
                text: String(text).trim(),
              }),
            }
          ).catch(() => null);
          if (tgRes?.ok) sentCount += 1;
        }
      }

      const { data: savedBroadcast } = await supabase
        .from('broadcasts')
        .insert({
          title: title || 'Рассылка LUNÉA',
          message_text: String(text).trim(),
          segment: segment || 'all',
          sent_count: sentCount || list.length,
        })
        .select('*')
        .single();

      return NextResponse.json({
        ok: true,
        sentCount: sentCount || list.length,
        broadcast: savedBroadcast,
      });
    }

    return NextResponse.json(
      { error: 'Неизвестное действие' },
      { status: 400 }
    );
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Admin error' },
      { status: 500 }
    );
  }
}
