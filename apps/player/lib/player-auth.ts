// Server-side helpers for resolving the calling player device from the
// player_token cookie.

import 'server-only';
import { cookies } from 'next/headers';
import { createAdminClient } from '@/lib/supabase/server';

export const PLAYER_TOKEN_COOKIE = 'bidly_player_token';

export type PlayerIdentity = { tokenId: string; venueId: string };

export async function readPlayerToken(): Promise<string | null> {
  const store = await cookies();
  return store.get(PLAYER_TOKEN_COOKIE)?.value ?? null;
}

export async function resolvePlayer(): Promise<PlayerIdentity | null> {
  const token = await readPlayerToken();
  if (!token) return null;

  const admin = createAdminClient();
  const { data, error } = await admin.rpc('validate_player_token', { p_token: token });
  if (error || !data || data.length === 0) return null;
  return { tokenId: data[0].token_id, venueId: data[0].venue_id };
}
