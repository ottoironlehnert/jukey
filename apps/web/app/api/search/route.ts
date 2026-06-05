import { NextResponse, type NextRequest } from 'next/server';
import { SearchSchema } from '@bidly/shared/schemas';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { searchYouTube } from '@/lib/youtube';
import { logger } from '@/lib/log';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const log = logger(request);
  const { searchParams } = new URL(request.url);
  const parsed = SearchSchema.safeParse({
    query: searchParams.get('q') ?? '',
    venueId: searchParams.get('venueId') ?? '',
  });
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'invalid_input', issues: parsed.error.flatten() },
      { status: 400 },
    );
  }
  const { query, venueId } = parsed.data;

  // Confirm the venue is active using the user-bound client — RLS lets anon
  // read active venues so this works without escalation.
  const supabase = await createClient();
  const { data: venue, error: venueErr } = await supabase
    .from('venues')
    .select('id')
    .eq('id', venueId)
    .eq('is_active', true)
    .maybeSingle();
  if (venueErr) {
    log.error({ err: venueErr.message }, 'search.venue_lookup_failed');
    return NextResponse.json({ error: venueErr.message }, { status: 500 });
  }
  if (!venue) return NextResponse.json({ error: 'venue_not_found' }, { status: 404 });

  let results;
  try {
    results = await searchYouTube(query);
  } catch (e) {
    const message = e instanceof Error ? e.message : 'youtube_failed';
    log.error({ err: message }, 'search.youtube_failed');
    return NextResponse.json({ error: message }, { status: 502 });
  }
  if (results.length === 0) return NextResponse.json({ results: [] });

  // Cache fetched songs (upsert by external_id). songs has RLS enabled with
  // a select-only policy for anon/auth — writes must go through the
  // service-role client. The blocklists are also locked down (no select
  // policy for anon), so same here.
  const admin = createAdminClient();

  const upsertPayload = results.map((r) => ({
    external_id: r.externalId,
    source: 'youtube',
    title: r.title,
    artist: r.artist,
    duration_seconds: r.durationSeconds,
    thumbnail_url: r.thumbnailUrl,
  }));

  const { data: upserted, error: upsertErr } = await admin
    .from('songs')
    .upsert(upsertPayload, { onConflict: 'external_id', ignoreDuplicates: false })
    .select('id, external_id, title, artist, duration_seconds, thumbnail_url, banned_globally');
  if (upsertErr) {
    log.error({ err: upsertErr.message }, 'search.songs_upsert_failed');
    return NextResponse.json({ error: upsertErr.message }, { status: 500 });
  }

  const [songBlocks, artistBlocks] = await Promise.all([
    admin.from('venue_song_blocklist').select('song_id').eq('venue_id', venueId),
    admin.from('venue_artist_blocklist').select('artist').eq('venue_id', venueId),
  ]);

  const blockedSongIds = new Set((songBlocks.data ?? []).map((r) => r.song_id));
  const blockedArtists = new Set(
    (artistBlocks.data ?? []).map((r) => r.artist.toLowerCase()),
  );

  const filtered = (upserted ?? []).filter(
    (s) =>
      !s.banned_globally &&
      !blockedSongIds.has(s.id) &&
      !blockedArtists.has(s.artist.toLowerCase()),
  );

  log.info({ venue_id: venueId, returned: filtered.length }, 'search.ok');
  return NextResponse.json({ results: filtered });
}
