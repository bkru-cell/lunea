import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';

const ADMIN_TG_IDS = new Set([685230653]);

async function isAdminRequest(adminTelegramId: number): Promise<boolean> {
  if (ADMIN_TG_IDS.has(adminTelegramId)) return true;
  if (!adminTelegramId) return false;
  try {
    const supabase = getSupabaseAdminClient();
    const { data } = await supabase
      .from('users')
      .select('is_admin')
      .eq('telegram_id', adminTelegramId)
      .maybeSingle();
    return Boolean(data?.is_admin);
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const adminTgId = Number(body?.adminTelegramId || 0);
    if (!(await isAdminRequest(adminTgId))) {
      return NextResponse.json({ error: 'Доступ запрещён' }, { status: 403 });
    }

    const userId = String(body?.userId || '').trim();
    if (!userId) {
      return NextResponse.json({ error: 'Не указан userId' }, { status: 400 });
    }

    const supabase = getSupabaseAdminClient();
    const updates: Record<string, unknown> = {};

    if (typeof body.plan_code === 'string') {
      updates.plan_code = body.plan_code;
      if (['free', 'sos'].includes(body.plan_code)) {
        updates.subscription_expires_at = null;
      } else if (typeof body.subscription_days === 'number' && body.subscription_days > 0) {
        const exp = new Date(Date.now() + body.subscription_days * 24 * 60 * 60 * 1000);
        updates.subscription_expires_at = exp.toISOString();
      } else if (body.subscription_expires_at !== undefined) {
        updates.subscription_expires_at = body.subscription_expires_at || null;
      }
    }

    if (typeof body.free_deep_readings_left === 'number') {
      updates.free_deep_readings_left = Math.max(0, Math.floor(body.free_deep_readings_left));
    }
    if (typeof body.paid_deep_readings_left === 'number') {
      updates.paid_deep_readings_left = Math.max(0, Math.floor(body.paid_deep_readings_left));
    }
    if (typeof body.crm_notes === 'string') {
      updates.crm_notes = body.crm_notes.trim();
    }

    const { data: updatedUser, error } = await supabase
      .from('users')
      .update(updates)
      .eq('id', userId)
      .select('*')
      .single();

    if (error) throw error;

    let createdOrder = null;
    const recordPayment = Boolean(body?.record_payment);
    const amountByn = Number(body?.payment_amount_byn || 0);

    if (recordPayment && amountByn > 0) {
      const amountRub = Math.round(amountByn * 28);
      const { data: orderRow } = await supabase
        .from('orders')
        .insert({
          user_id: userId,
          plan_code: updatedUser.plan_code || body.plan_code || 'sos',
          amount_rub: amountRub,
          currency: 'BYN',
          status: 'paid',
          provider: 'manual',
          metadata: {
            title: 'Ручная оплата',
            amount_byn: amountByn,
            amount_rub: amountRub,
          },
        })
        .select('*')
        .single();
      createdOrder = orderRow || null;
    }

    return NextResponse.json({ ok: true, user: updatedUser, order: createdOrder });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Update error' },
      { status: 500 }
    );
  }
}