// Browser Supabase client — anonymous. Used only for Realtime subscriptions
// on the queue (RLS allows public reads). All write operations go through
// /api/player/* routes which use the service-role client + token auth.

import { createBrowserClient } from '@supabase/ssr';
import type { Database } from '@/types/database';

export function createClient() {
  return createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}
