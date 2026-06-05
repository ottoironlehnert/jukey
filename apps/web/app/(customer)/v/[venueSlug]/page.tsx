import Link from 'next/link';
import { notFound } from 'next/navigation';
import { computeFloor } from '@bidly/shared/pricing';
import { createClient } from '@/lib/supabase/server';
import type { Metadata } from 'next';
import { LiveQueue, type QueueItem } from '@/components/customer/LiveQueue';
import { FirstTimeOverlay } from '@/components/customer/FirstTimeOverlay';
import { LocaleSwitch } from '@/components/customer/LocaleSwitch';
import { tr, trOutbidBody, trQueueDepthSummary } from '@/lib/i18n';
import { getLocale } from '@/lib/i18n-server';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ venueSlug: string }>;
}): Promise<Metadata> {
  const { venueSlug } = await params;
  const supabase = await createClient();
  const { data: venue } = await supabase
    .from('venues')
    .select('name, city')
    .eq('slug', venueSlug)
    .eq('is_active', true)
    .maybeSingle();
  if (!venue) return { title: 'Jukey' };
  const title = `${venue.name} · Jukey`;
  const description = `Pick the next song at ${venue.name} in ${venue.city}.`;
  return {
    title,
    description,
    openGraph: { title, description, type: 'website' },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default async function VenueHomePage({
  params,
}: {
  params: Promise<{ venueSlug: string }>;
}) {
  const { venueSlug } = await params;
  const supabase = await createClient();

  const { data: venue } = await supabase
    .from('venues')
    .select('id, slug, name, city, base_price_cents, learned_multiplier, timezone, is_active')
    .eq('slug', venueSlug)
    .eq('is_active', true)
    .maybeSingle();
  if (!venue) notFound();

  const locale = await getLocale();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  const currentUserId = user?.id ?? null;

  const initialQueue = await fetchQueue(supabase, venue.id);
  const queueDepth = initialQueue.filter((q) => q.status === 'queued').length;

  // If we have a logged-in user, check whether they've been outbid on a song
  // here in the last 10 minutes. We use the audit row in bids
  // (is_outbid = true) joined back to the queue + song for display.
  type OutbidInfo = { songExternalId: string; title: string; currentTopCents: number };
  let recentlyOutbid: OutbidInfo | null = null;
  if (currentUserId) {
    const tenMinAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const { data: outbidBids } = await supabase
      .from('bids')
      .select(`
        amount_cents,
        created_at,
        queue:queue_id (
          id,
          status,
          current_bid_cents,
          venue_id,
          songs:song_id ( external_id, title )
        )
      `)
      .eq('user_id', currentUserId)
      .eq('is_outbid', true)
      .gte('created_at', tenMinAgo)
      .order('created_at', { ascending: false })
      .limit(5);
    for (const row of outbidBids ?? []) {
      const q = Array.isArray(row.queue) ? row.queue[0] : row.queue;
      if (!q || q.venue_id !== venue.id) continue;
      // Only flag if the queue row is still ahead (queued or playing) — they
      // might be able to re-bid to take it back.
      if (q.status !== 'queued' && q.status !== 'playing') continue;
      const s = Array.isArray(q.songs) ? q.songs[0] : q.songs;
      if (!s) continue;
      recentlyOutbid = {
        songExternalId: s.external_id,
        title: s.title,
        currentTopCents: q.current_bid_cents,
      };
      break;
    }
  }

  const floor = computeFloor({
    venue: {
      basePriceCents: venue.base_price_cents,
      learnedMultiplier: Number(venue.learned_multiplier),
      timezone: venue.timezone,
    },
    now: new Date(),
    queueDepth,
  });

  return (
    <main className="min-h-screen bg-gradient-jukey">
      <FirstTimeOverlay venueName={venue.name} locale={locale} />
      <div className="mx-auto max-w-2xl px-6 pb-16 pt-10">
        <header className="flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
              {venue.city}
            </p>
            <h1 className="mt-1 text-4xl font-bold tracking-tight sm:text-5xl">{venue.name}</h1>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-2">
            <LocaleSwitch current={locale} />
            <Link
              href={`/v/${venueSlug}/search`}
              className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition hover:scale-[1.02] hover:shadow"
            >
              + {tr(locale, 'venue.add_a_song')}
            </Link>
          </div>
        </header>

        <section className="mt-8 rounded-2xl border border-primary/20 bg-primary/5 p-5 backdrop-blur">
          <div className="flex items-baseline justify-between gap-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-widest text-primary">
                {tr(locale, 'venue.min_bid_label')}
              </p>
              <p className="mt-1 text-4xl font-bold tabular-nums text-foreground">
                €{(floor / 100).toFixed(2)}
              </p>
            </div>
            <p className="text-right text-xs leading-relaxed text-muted-foreground">
              {queueDepth === 0
                ? tr(locale, 'venue.queue_empty_summary')
                : trQueueDepthSummary(locale, queueDepth)}
            </p>
          </div>
        </section>

        {recentlyOutbid && (
          <aside className="mt-6 rounded-2xl border-2 border-primary bg-primary/10 p-4">
            <p className="text-xs font-semibold uppercase tracking-widest text-primary">
              {tr(locale, 'venue.outbid_title')}
            </p>
            <p className="mt-1 text-base">
              {trOutbidBody(locale, recentlyOutbid.title, recentlyOutbid.currentTopCents)}
            </p>
            <Link
              href={`/v/${venueSlug}/bid/${encodeURIComponent(recentlyOutbid.songExternalId)}`}
              className="mt-3 inline-block rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-sm transition hover:scale-[1.02]"
            >
              {tr(locale, 'venue.outbid_cta')}
            </Link>
          </aside>
        )}

        <section className="mt-10">
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
            {tr(locale, 'venue.up_next')}
          </h2>
          <LiveQueue venueId={venue.id} initial={initialQueue} currentUserId={currentUserId} />
        </section>
      </div>
    </main>
  );
}

async function fetchQueue(
  supabase: Awaited<ReturnType<typeof createClient>>,
  venueId: string,
): Promise<QueueItem[]> {
  const { data } = await supabase
    .from('queue')
    .select(
      `
        id,
        current_bid_cents,
        status,
        queued_at,
        user_id,
        songs:song_id ( title, artist, thumbnail_url, duration_seconds )
      `,
    )
    .eq('venue_id', venueId)
    .in('status', ['queued', 'playing'])
    .order('status', { ascending: false })
    .order('current_bid_cents', { ascending: false })
    .order('queued_at', { ascending: true });

  return (data ?? []).map((row) => {
    const s = row.songs as
      | { title: string; artist: string; thumbnail_url: string | null; duration_seconds: number }
      | { title: string; artist: string; thumbnail_url: string | null; duration_seconds: number }[]
      | null;
    const song = Array.isArray(s) ? (s[0] ?? null) : (s ?? null);
    return {
      id: row.id,
      current_bid_cents: row.current_bid_cents,
      status: row.status,
      queued_at: row.queued_at,
      user_id: row.user_id,
      song,
    };
  });
}
