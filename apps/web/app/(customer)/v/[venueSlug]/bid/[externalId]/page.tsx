import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { computeFloor, minOutbidCents } from '@bidly/shared/pricing';
import { createClient } from '@/lib/supabase/server';
import { BidForm } from '@/components/customer/BidForm';

export const dynamic = 'force-dynamic';

export default async function BidPage({
  params,
}: {
  params: Promise<{ venueSlug: string; externalId: string }>;
}) {
  const { venueSlug, externalId } = await params;
  const supabase = await createClient();

  const { data: venue } = await supabase
    .from('venues')
    .select('id, slug, name, base_price_cents, learned_multiplier, timezone, max_bid_cents')
    .eq('slug', venueSlug)
    .eq('is_active', true)
    .maybeSingle();
  if (!venue) notFound();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect(
      `/auth/magic-link?next=${encodeURIComponent(`/v/${venueSlug}/bid/${externalId}`)}`,
    );
  }

  const { data: song } = await supabase
    .from('songs')
    .select('id, external_id, title, artist, duration_seconds, thumbnail_url, banned_globally')
    .eq('external_id', externalId)
    .maybeSingle();
  if (!song || song.banned_globally) notFound();

  // Profile (credit balance).
  const { data: profile } = await supabase
    .from('profiles')
    .select('credit_balance_cents')
    .eq('id', user.id)
    .maybeSingle();
  const credits = profile?.credit_balance_cents ?? 0;

  // Existing queue row for this song (per-song auction).
  const { data: existing } = await supabase
    .from('queue')
    .select('id, current_bid_cents, user_id')
    .eq('venue_id', venue.id)
    .eq('song_id', song.id)
    .eq('status', 'queued')
    .maybeSingle();

  // Queue depth (for floor calc on first bid).
  const { count: depthCount } = await supabase
    .from('queue')
    .select('id', { count: 'exact', head: true })
    .eq('venue_id', venue.id)
    .eq('status', 'queued');

  const queueDepth = (depthCount ?? 0) - (existing ? 1 : 0);

  let minRequired: number;
  let outbidding = false;
  if (existing) {
    outbidding = existing.user_id !== user.id;
    minRequired = outbidding
      ? minOutbidCents(existing.current_bid_cents)
      : existing.current_bid_cents + 50;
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

  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <header className="mb-6 flex items-baseline justify-between">
        <h1 className="text-2xl font-bold tracking-tight">Place a bid</h1>
        <Link href={`/v/${venueSlug}/search`} className="text-sm text-muted-foreground underline">
          ← Back to search
        </Link>
      </header>

      <section className="flex items-center gap-3 rounded-md border p-3">
        {song.thumbnail_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={song.thumbnail_url} alt="" className="h-14 w-14 rounded object-cover" />
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{song.title}</p>
          <p className="truncate text-sm text-muted-foreground">{song.artist}</p>
        </div>
      </section>

      <p className="mt-4 text-sm text-muted-foreground">
        You have <strong>€{(credits / 100).toFixed(2)}</strong> in credits.{' '}
        <Link href={`/v/${venueSlug}/wallet`} className="underline">
          Top up
        </Link>
      </p>

      {existing && (
        <p className="mt-2 text-sm">
          {outbidding ? (
            <>
              Current top bid: <strong>€{(existing.current_bid_cents / 100).toFixed(2)}</strong>. To
              outbid, you need <strong>€{(minRequired / 100).toFixed(2)}</strong> or more.
            </>
          ) : (
            <>You currently hold this slot at €{(existing.current_bid_cents / 100).toFixed(2)}. Raise your own bid for €{(minRequired / 100).toFixed(2)}+.</>
          )}
        </p>
      )}

      <BidForm
        venueId={venue.id}
        venueSlug={venue.slug}
        songExternalId={song.external_id}
        minRequired={minRequired}
        maxBidCents={Math.min(venue.max_bid_cents, credits || venue.max_bid_cents)}
        credits={credits}
      />
    </main>
  );
}
