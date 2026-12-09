import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase';
import { UserMemory, UserProfile } from '@/types/lunea';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      userId,
      user,
      memory,
      action,
      factIndex,
      pushMorningEnabled,
      pushEveningEnabled,
    } = body || {};

    let nextUser: UserProfile | null = user || null;
    let nextMemory: UserMemory | null = memory || null;

    if (
      action === 'delete_fact' &&
      typeof factIndex === 'number' &&
      nextMemory
    ) {
      const currentFacts = Array.isArray(nextMemory.facts)
        ? [...nextMemory.facts]
        : [];
      currentFacts.splice(factIndex, 1);
      nextMemory = { ...nextMemory, facts: currentFacts };
    }

    if (action === 'clear_memory' && nextMemory) {
      nextMemory = {
        ...nextMemory,
        facts: [],
        relationships_context: [],
        recent_tarot: [],
      };
    }

    if (action === 'toggle_notifications' && nextUser) {
      nextUser = {
        ...nextUser,
        push_morning_enabled:
          typeof pushMorningEnabled === 'boolean'
            ? pushMorningEnabled
            : nextUser.push_morning_enabled,
        push_evening_enabled:
          typeof pushEveningEnabled === 'boolean'
            ? pushEveningEnabled
            : nextUser.push_evening_enabled,
      };
    }

    try {
      if (userId) {
        const supabase = getSupabaseAdminClient();

        if (
          (action === 'delete_fact' || action === 'clear_memory') &&
          nextMemory
        ) {
          await supabase.from('user_memory').upsert({
            user_id: userId,
            facts: nextMemory.facts || [],
            relationships_context: nextMemory.relationships_context || [],
            recent_tarot: nextMemory.recent_tarot || [],
          });
        }

        if (action === 'toggle_notifications' && nextUser) {
          await supabase
            .from('users')
            .update({
              push_morning_enabled: nextUser.push_morning_enabled,
              push_evening_enabled: nextUser.push_evening_enabled,
            })
            .eq('id', userId);
        }
      }
    } catch {
      // В режиме предпросмотра без сети не прерываем работу
    }

    return NextResponse.json({
      ok: true,
      user: nextUser,
      memory: nextMemory,
    });
  } catch (error: unknown) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'Profile update error',
      },
      { status: 500 }
    );
  }
}
