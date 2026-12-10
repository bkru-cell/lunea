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

export async function GET(req: NextRequest) {
  const adminTgId = Number(req.nextUrl.searchParams.get('adminTelegramId') || 0);
  if (!(await isAdminRequest(adminTgId))) {
    return NextResponse.json({ error: 'Доступ запрещён' }, { status: 403 });
  }

  try {
    const supabase = getSupabaseAdminClient();
    const [{ data: users, error: uErr }, { data: orders, error: oErr }] =
      await Promise.all([
        supabase
          .from('users')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(5000),
        supabase
          .from('orders')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(10000),
      ]);

    if (uErr) throw uErr;
    if (oErr) throw oErr;

    return NextResponse.json(
      { users: users || [], orders: orders || [] },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'CRM load error' },
      { status: 500 }
    );
  }
}