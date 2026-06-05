import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';
import { resolvePlayer } from '@/lib/player-auth';

export const runtime = 'nodejs';

const VALID_STATES = new Set(['idle', 'playing', 'paused']);

export async function POST(request: NextRequest) {
  const identity = await resolvePlayer();
  if (!identity) return NextResponse.json({ error: 'not_authenticated' }, { status: 401 });

  const body = (await request.json().catch(() => ({}))) as {
    state?: string;
    currentQueueId?: string | null;
  };
  const state = (body.state ?? 'idle').toLowerCase();
  if (!VALID_STATES.has(state)) {
    return NextResponse.json({ error: 'invalid_state' }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data, error } = await admin.rpc('heartbeat_player', {
    p_token_id: identity.tokenId,
    p_state: state,
    p_current_queue_id: body.currentQueueId ?? null,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? { ok: false });
}
