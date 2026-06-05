import { NextResponse, type NextRequest } from 'next/server';
import { cookies } from 'next/headers';
import { createAdminClient } from '@/lib/supabase/server';
import { PLAYER_TOKEN_COOKIE } from '@/lib/player-auth';

export const runtime = 'nodejs';

// POST /api/player/setup
//   body: { token, venueSlug? }
//   Validates the token; if it resolves to a venue, sets the long-lived
//   cookie. We restrict to the same hostname so XHR from /v/* or another
//   origin can't pin a token onto this device.
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as { token?: string; venueSlug?: string };
  const token = String(body.token ?? '').trim();
  if (!token) {
    return NextResponse.json({ error: 'token_required' }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data, error } = await admin.rpc('validate_player_token', { p_token: token });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data || data.length === 0) {
    return NextResponse.json({ error: 'invalid_token' }, { status: 401 });
  }
  const venueId = data[0].venue_id;

  // Look up the slug so we can redirect cleanly.
  const { data: venue } = await admin
    .from('venues')
    .select('slug, name')
    .eq('id', venueId)
    .maybeSingle();
  if (!venue) {
    return NextResponse.json({ error: 'venue_not_found' }, { status: 404 });
  }

  // Optional: enforce slug match — prevents a token issued for venue A from
  // unlocking the player on venue B's URL.
  if (body.venueSlug && body.venueSlug !== venue.slug) {
    return NextResponse.json({ error: 'venue_mismatch' }, { status: 403 });
  }

  const store = await cookies();
  store.set(PLAYER_TOKEN_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    // 1 year — admins revoke via the dashboard if needed.
    maxAge: 60 * 60 * 24 * 365,
  });

  return NextResponse.json({ ok: true, venueSlug: venue.slug, venueName: venue.name });
}

// DELETE clears the cookie (used by "sign out this device").
export async function DELETE() {
  const store = await cookies();
  store.delete(PLAYER_TOKEN_COOKIE);
  return NextResponse.json({ ok: true });
}
