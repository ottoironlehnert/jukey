import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';
import { resolvePlayer } from '@/lib/player-auth';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  const identity = await resolvePlayer();
  if (!identity) return NextResponse.json({ error: 'not_authenticated' }, { status: 401 });

  const body = (await request.json().catch(() => ({}))) as { queueId?: string };
  const queueId = String(body.queueId ?? '').trim();
  if (!queueId) return NextResponse.json({ error: 'queue_id_required' }, { status: 400 });

  const admin = createAdminClient();
  const { data, error } = await admin.rpc('complete_playing', {
    p_venue_id: identity.venueId,
    p_queue_id: queueId,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? { ok: false });
}
