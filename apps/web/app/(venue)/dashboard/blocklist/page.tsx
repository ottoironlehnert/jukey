import { revalidatePath } from 'next/cache';
import { resolveDashboardVenue, requireVenueAccess } from '@/lib/venue';
import { createAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

async function blockArtist(formData: FormData) {
  'use server';
  const venueId = String(formData.get('venueId'));
  const artist = String(formData.get('artist') ?? '').trim();
  if (!artist) return;
  await requireVenueAccess(venueId);
  const admin = createAdminClient();
  await admin
    .from('venue_artist_blocklist')
    .insert({ venue_id: venueId, artist })
    .select();
  revalidatePath('/dashboard/blocklist');
}

async function unblockArtist(formData: FormData) {
  'use server';
  const venueId = String(formData.get('venueId'));
  const artist = String(formData.get('artist'));
  await requireVenueAccess(venueId);
  const admin = createAdminClient();
  await admin
    .from('venue_artist_blocklist')
    .delete()
    .eq('venue_id', venueId)
    .eq('artist', artist);
  revalidatePath('/dashboard/blocklist');
}

async function unblockSong(formData: FormData) {
  'use server';
  const venueId = String(formData.get('venueId'));
  const songId = String(formData.get('songId'));
  await requireVenueAccess(venueId);
  const admin = createAdminClient();
  await admin
    .from('venue_song_blocklist')
    .delete()
    .eq('venue_id', venueId)
    .eq('song_id', songId);
  revalidatePath('/dashboard/blocklist');
}

export default async function BlocklistPage() {
  const { venueId } = await resolveDashboardVenue();
  const admin = createAdminClient();

  const [{ data: songRows }, { data: artistRows }] = await Promise.all([
    admin
      .from('venue_song_blocklist')
      .select(
        `
          song_id,
          reason,
          blocked_at,
          songs:song_id ( title, artist, thumbnail_url )
        `,
      )
      .eq('venue_id', venueId)
      .order('blocked_at', { ascending: false }),
    admin
      .from('venue_artist_blocklist')
      .select('artist, blocked_at')
      .eq('venue_id', venueId)
      .order('blocked_at', { ascending: false }),
  ]);

  return (
    <main className="mx-auto max-w-4xl px-6 py-10">
      <h1 className="text-2xl font-bold tracking-tight">Blocklist</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Songs and artists customers can&apos;t bid on at this venue.
      </p>

      <section className="mt-8 rounded-lg border p-5">
        <h2 className="text-lg font-semibold">Blocked artists</h2>

        <form action={blockArtist} className="mt-4 flex gap-2">
          <input type="hidden" name="venueId" value={venueId} />
          <input
            type="text"
            name="artist"
            placeholder="e.g. Reggaetonero del Mar"
            required
            className="flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
          >
            Block
          </button>
        </form>

        <ul className="mt-4 divide-y rounded-md border">
          {(artistRows ?? []).length === 0 && (
            <li className="p-4 text-sm text-muted-foreground">No blocked artists.</li>
          )}
          {(artistRows ?? []).map((row) => (
            <li key={row.artist} className="flex items-center justify-between p-3 text-sm">
              <span>{row.artist}</span>
              <form action={unblockArtist}>
                <input type="hidden" name="venueId" value={venueId} />
                <input type="hidden" name="artist" value={row.artist} />
                <button type="submit" className="text-xs text-destructive underline">
                  Unblock
                </button>
              </form>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-8 rounded-lg border p-5">
        <h2 className="text-lg font-semibold">Blocked songs</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Songs are added here from the venue&apos;s player UI when staff skips them. (Player app
          ships in Sprint 6.)
        </p>

        <ul className="mt-4 divide-y rounded-md border">
          {(songRows ?? []).length === 0 && (
            <li className="p-4 text-sm text-muted-foreground">No blocked songs.</li>
          )}
          {(songRows ?? []).map((row) => {
            const s = row.songs as
              | { title: string; artist: string; thumbnail_url: string | null }
              | { title: string; artist: string; thumbnail_url: string | null }[]
              | null;
            const song = Array.isArray(s) ? s[0] : s;
            return (
              <li key={row.song_id} className="flex items-center justify-between p-3 text-sm">
                <div className="flex items-center gap-3">
                  {song?.thumbnail_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={song.thumbnail_url}
                      alt=""
                      className="h-8 w-8 rounded object-cover"
                    />
                  )}
                  <div>
                    <p className="font-medium">{song?.title ?? '(unknown)'}</p>
                    <p className="text-xs text-muted-foreground">{song?.artist ?? ''}</p>
                  </div>
                </div>
                <form action={unblockSong}>
                  <input type="hidden" name="venueId" value={venueId} />
                  <input type="hidden" name="songId" value={row.song_id} />
                  <button type="submit" className="text-xs text-destructive underline">
                    Unblock
                  </button>
                </form>
              </li>
            );
          })}
        </ul>
      </section>
    </main>
  );
}
