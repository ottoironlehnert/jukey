import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';
import { resolvePlayer } from '@/lib/player-auth';

export const runtime = 'nodejs';

export async function POST() {
  const identity = await resolvePlayer();
  if (!identity) {
    return NextResponse.json({ error: 'not_authenticated' }, { status: 401 });
  }

  const admin = createAdminClient();
  const { data, error } = await admin.rpc('claim_next_queue', {
    p_venue_id: identity.venueId,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? { ok: false });
}
