import { NextResponse, type NextRequest } from 'next/server';
import * as Sentry from '@sentry/nextjs';
import { createAdminClient } from '@/lib/supabase/admin';
import { isWithinOpeningHours } from '@/lib/opening-hours';
import { logger } from '@/lib/log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Run by Vercel Cron (see vercel.json). For local testing, set CRON_SECRET
// in env and curl with `Authorization: Bearer $CRON_SECRET`.
//
// Logic:
//   1. SQL returns all active venues whose heartbeat is older than the
//      threshold (default 2 minutes).
//   2. Filter in JS for venues currently inside their declared opening_hours.
//   3. For each match, capture a Sentry event tagged `player_offline` so
//      operations gets a push notification via the Sentry mobile app.
//
// Re-running every minute is fine — Sentry de-dupes events by tag/message
// at the project level when an alert rule is configured for "if seen
// within N minutes".
export async function GET(request: NextRequest) {
  const log = logger(request);

  const expectedSecret = process.env.CRON_SECRET;
  const isVercelCron = request.headers.get('x-vercel-cron') === '1';
  const auth = request.headers.get('authorization');
  const ok =
    isVercelCron ||
    (expectedSecret != null && auth === `Bearer ${expectedSecret}`);
  if (!ok) {
    log.warn('cron.unauthorized');
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const admin = createAdminClient();
  const { data, error } = await admin.rpc('stale_player_venues', {
    p_threshold: '2 minutes',
  });
  if (error) {
    log.error({ err: error.message }, 'cron.stale_lookup_failed');
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  type Row = {
    venue_id: string;
    slug: string;
    name: string;
    timezone: string;
    opening_hours: unknown;
    last_heartbeat_at: string | null;
  };

  const rows = (data as Row[] | null) ?? [];
  const alerting = rows.filter((r) => isWithinOpeningHours(r.opening_hours, r.timezone));

  for (const v of alerting) {
    const minutesStale = v.last_heartbeat_at
      ? Math.round((Date.now() - new Date(v.last_heartbeat_at).getTime()) / 60_000)
      : null;

    Sentry.captureMessage(
      `Player offline at ${v.name} (${v.slug}) — ${
        minutesStale === null ? 'no heartbeat ever' : `${minutesStale}min stale`
      }`,
      {
        level: 'warning',
        tags: {
          player_offline: 'true',
          venue_slug: v.slug,
        },
        extra: {
          venue_id: v.venue_id,
          last_heartbeat_at: v.last_heartbeat_at,
          minutes_stale: minutesStale,
        },
      },
    );
    log.warn(
      { venue_id: v.venue_id, slug: v.slug, minutes_stale: minutesStale },
      'cron.player_offline_alert',
    );
  }

  return NextResponse.json({
    ok: true,
    stale_count: rows.length,
    alerted_count: alerting.length,
    scanned_at: new Date().toISOString(),
  });
}
