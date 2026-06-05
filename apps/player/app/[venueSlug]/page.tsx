import { notFound, redirect } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/server';
import { resolvePlayer } from '@/lib/player-auth';
import { PlayerView } from '@/components/PlayerView';

export const dynamic = 'force-dynamic';

export default async function PlayerPage({
  params,
  searchParams,
}: {
  params: Promise<{ venueSlug: string }>;
  searchParams: Promise<{ display?: string }>;
}) {
  const { venueSlug } = await params;
  const { display } = await searchParams;

  const admin = createAdminClient();
  const { data: venue } = await admin
    .from('venues')
    .select('id, slug, name, city, is_active')
    .eq('slug', venueSlug)
    .maybeSingle();
  if (!venue || !venue.is_active) notFound();

  const identity = await resolvePlayer();
  if (!identity) {
    redirect(`/${venueSlug}/setup`);
  }
  if (identity.venueId !== venue.id) {
    redirect(`/${venueSlug}/setup?error=venue_mismatch`);
  }

  return (
    <PlayerView
      venueId={venue.id}
      venueSlug={venue.slug}
      venueName={venue.name}
      tvMode={display === 'tv'}
    />
  );
}
