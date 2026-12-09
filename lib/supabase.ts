import { createClient, SupabaseClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://nkpjnbndrvpketqnupcz.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5rcGpuYm5kcnZwa2V0cW51cGN6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3NjU1NzksImV4cCI6MjExMjM0MTU3OX0.43e0PYyX-d6mrPOCzA9MBDgqINKjhuNwORS-E9FEsYc';
const SUPABASE_SERVICE_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5rcGpuYm5kcnZwa2V0cW51cGN6Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5Njc2NTU3OSwiZXhwIjoyMTEyMzQxNTc5fQ.R9Sjau6VLo11SIuGI0ueJ1T0TpBxKltwzZyreUzV9Qc';

let browserClient: SupabaseClient | null = null;

export function getSupabaseBrowserClient(): SupabaseClient {
  if (!browserClient) {
    browserClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }

  return browserClient;
}

export function getSupabaseAdminClient(): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
