import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';

export async function GET(req: NextRequest) {
  const userId = req.nextUrl.searchParams.get('userId');
  if (!userId || userId === '00000000-0000-0000-0000-000000000001') {
    return NextResponse.json({ count: 0 });
  }

  try {
    const supabase = getSupabaseAdminClient();
    const { count } = await supabase
      .from('users')
      .select('id', { count: 'exact', head: true })
      .eq('referred_by', userId);

    return NextResponse.json({ count: count || 0 });
  } catch {
    return NextResponse.json({ count: 0 });
  }
}