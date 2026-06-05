import { NextResponse, type NextRequest } from 'next/server';
import { PlaceBidSchema } from '@bidly/shared/schemas';
import { computeFloor, minOutbidCents } from '@bidly/shared/pricing';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logger } from '@/lib/log';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  const log = logger(request);
  const body = (await request.json().catch(() => ({}))) as unknown;
  const parsed = PlaceBidSchema.safeParse(body);
  if (!parsed.success) {
    log.warn({ issues: parsed.error.flatten() }, 'bid.invalid_input');
    return NextResponse.json(
      { error: 'invalid_input', issues: parsed.error.flatten() },
      { status: 400 },
    );
  }
  const { venueId, songExternalId, bidCents, staffCode } = parsed.data;

  // Auth: must be signed in.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    log.warn('bid.not_authenticated');
    return NextResponse.json({ error: 'not_authenticated' }, { status: 401 });
  }

  const reqLog = log.child({ user_id: user.id, venue_id: venueId, bid_cents: bidCents });

  // Fetch venue (active) + queue state for floor computation.
  const admin = createAdminClient();
  const { data: venue, error: venueErr } = await admin
    .from('venues')
    .select('id, base_price_cents, learned_multiplier, timezone, max_bid_cents, is_active')
    .eq('id', venueId)
    .eq('is_active', true)
    .maybeSingle();
  if (venueErr) {
    reqLog.error({ err: venueErr.message }, 'bid.venue_lookup_failed');
    return NextResponse.json({ error: venueErr.message }, { status: 500 });
  }
  if (!venue) {
    reqLog.warn('bid.venue_not_found');
    return NextResponse.json({ error: 'venue_not_found' }, { status: 404 });
  }

  if (bidCents > venue.max_bid_cents) {
    return NextResponse.json(
      { error: 'bid_above_max', max: venue.max_bid_cents },
      { status: 400 },
    );
  }

  // Find the existing queue row for this song, if any.
  const { data: existing } = await admin
    .from('queue')
    .select('id, current_bid_cents, user_id, songs:song_id(external_id)')
    .eq('venue_id', venueId)
    .eq('status', 'queued')
    .order('current_bid_cents', { ascending: false });

  const matching = (existing ?? []).find((row) => {
    const s = row.songs as { external_id?: string } | { external_id?: string }[] | null;
    const externalId = Array.isArray(s) ? s[0]?.external_id : s?.external_id;
    return externalId === songExternalId;
  });

  // Queue depth = queued rows that aren't the row we'd be replacing.
  const queueDepth = (existing ?? []).length - (matching ? 1 : 0);

  let minRequired: number;
  if (matching) {
    if (matching.user_id === user.id) {
      // Same user raising their own bid — just require strict increase + €0.50 step.
      minRequired = matching.current_bid_cents + 50;
    } else {
      minRequired = minOutbidCents(matching.current_bid_cents);
    }
  } else {
    minRequired = computeFloor({
      venue: {
        basePriceCents: venue.base_price_cents,
        learnedMultiplier: Number(venue.learned_multiplier),
        timezone: venue.timezone,
      },
      now: new Date(),
      queueDepth,
    });
  }

  if (bidCents < minRequired) {
    reqLog.info({ min_required: minRequired }, 'bid.below_min');
    return NextResponse.json(
      {
        error: 'below_min_required',
        min_required: minRequired,
        current_top: matching?.current_bid_cents ?? null,
      },
      { status: 400 },
    );
  }

  // Call the atomic SQL function.
  const { data: rpcData, error: rpcErr } = await admin.rpc('place_bid', {
    p_user_id: user.id,
    p_venue_id: venueId,
    p_song_external_id: songExternalId,
    p_bid_cents: bidCents,
    p_min_required: minRequired,
    p_staff_code: staffCode ?? undefined,
  });

  if (rpcErr) {
    reqLog.error({ err: rpcErr.message }, 'bid.rpc_failed');
    return NextResponse.json({ error: rpcErr.message }, { status: 500 });
  }
  const result = rpcData as { ok: boolean; error?: string; queue_id?: string; outbid?: boolean };

  if (!result.ok) {
    reqLog.warn({ result }, 'bid.rejected');
    const status = result.error === 'insufficient_credits' ? 402 : 400;
    return NextResponse.json(result, { status });
  }
  reqLog.info({ queue_id: result.queue_id, outbid: result.outbid }, 'bid.placed');
  return NextResponse.json(result);
}
