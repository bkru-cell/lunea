import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';

export const CURRENT_TERMS_VERSION = '1.0';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const userId = body?.userId as string | undefined;
    const telegramId = body?.telegramId ?? null;
    const version = String(body?.version || CURRENT_TERMS_VERSION);

    if (!userId) {
      return NextResponse.json({ error: 'userId is required' }, { status: 400 });
    }

    const forwardedFor = req.headers.get('x-forwarded-for') || '';
    const ipAddress =
      forwardedFor.split(',')[0]?.trim() ||
      req.headers.get('x-real-ip') ||
      null;
    const userAgent = req.headers.get('user-agent') || null;
    const acceptedAt = new Date().toISOString();

    const supabase = getSupabaseAdminClient();

    const { error: consentErr } = await supabase.from('user_consents').insert({
      user_id: userId,
      telegram_id: telegramId ? Number(telegramId) : null,
      terms_version: version,
      accepted_at: acceptedAt,
      ip_address: ipAddress,
      user_agent: userAgent,
    });

    if (consentErr) {
      console.error('user_consents insert error:', consentErr);
      return NextResponse.json({ error: consentErr.message }, { status: 500 });
    }

    const { data: updatedUser, error: userErr } = await supabase
      .from('users')
      .update({
        terms_accepted_at: acceptedAt,
        terms_version: version,
      })
      .eq('id', userId)
      .select('*')
      .single();

    if (userErr) {
      return NextResponse.json({ error: userErr.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, user: updatedUser });
  } catch (e: unknown) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Failed to save consent' },
      { status: 500 }
    );
  }
}