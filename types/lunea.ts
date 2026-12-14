import { PlanCode } from '@/lib/constants';

export type MainFocus = 'relationships' | 'anxiety' | 'choice' | 'curiosity';
export type CompanionMode = 'listen' | 'analyze' | 'prepare';
export type MoodState = 'calm' | 'anxious' | 'inspired' | 'tired' | 'uncertain' | 'romantic';
export type ReadingType = 'screenshot' | 'tarot' | 'daily_card' | 'compatibility' | 'pdf_report';

export interface UserProfile {
  id: string;
  telegram_id: number;
  username: string | null;
  first_name: string | null;
  display_name: string | null;
  birth_date: string | null;
  birth_time: string | null;
  birth_city: string | null;
  main_focus: MainFocus | null;
  onboarding_completed: boolean;
  terms_accepted_at?: string | null;
  terms_version?: string | null;

  plan_code: PlanCode;
  subscription_expires_at: string | null;
  free_deep_readings_left: number;
  paid_deep_readings_left: number;
  companion_messages_used: number;
  daily_requests_used: number;
  daily_requests_reset_at: string;

  referral_code: string;
  referred_by: string | null;
  referral_bonus_granted: boolean;
  push_morning_enabled: boolean;
  push_evening_enabled: boolean;

  is_admin: boolean;
  crm_notes: string | null;
  last_active_at: string;
  created_at: string;
}

export interface MemoryFact {
  id: string;
  text: string;
  category?: 'relationship' | 'emotion' | 'goal' | 'other';
  created_at: string;
}

export interface UserMemory {
  user_id: string;
  astro_summary: {
    sun?: string;
    moon?: string;
    venus?: string;
    ascendant?: string;
    summary_text?: string;
  };
  relationships_context: Array<{
    name?: string;
    status?: string;
    note?: string;
  }>;
  facts: MemoryFact[];
  recent_tarot: Array<{
    card_name: string;
    spread?: string;
    date: string;
  }>;
  mood_history: Array<{
    date: string;
    mood: MoodState;
  }>;
  updated_at: string;
}

export interface ScreenshotAnalysisResult {
  support: string;
  what_is_happening: string;
  what_to_notice: string;
  replies: {
    soft: string;
    boundaries: string;
    flirt: string;
  };
}