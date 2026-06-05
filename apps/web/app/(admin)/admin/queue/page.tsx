import Link from 'next/link';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

async function skipQueueRow(formData: FormData) {
  'use server';
  await requireAdmin();
  const venueId = String(formData.get('venueId'));
  const queueId = String(formData.get('queueId'));
  const reason = String(formData.get('reason') ?? 'admin_skip').trim() || 'admin_skip';

  const admin = createAdminClient();
  const { error } = await admin.rpc('admin_skip_queue', {
    p_venue_id: venueId,
    p_queue_id: queueId,
    p_reason: reason,
  });
  if (error) throw new Error(error.message);
  revalidatePath(`/admin/queue?venueId=${venueId}`);
}

async function blockSong(formData: FormData) {
  'use server';
  await requireAdmin();
  const venueId = String(formData.get('venueId'));
  const songId = String(formData.get('songId'));
  const reason = String(formData.get('reason') ?? '').trim() || null;

  const admin = createAdminClient();
  const { error } = await admin.rpc('admin_block_song', {
    p_venue_id: venueId,
    p_song_id: songId,
    p_reason: reason ?? undefined,
  });
  if (error) throw new Error(error.message);
  revalidatePath(`/admin/queue?venueId=${venueId}`);
}

export default async function AdminQueuePage({
  searchParams,
}: {
  searchParams: Promise<{ venueId?: string }>;
}) {
  await requireAdmin();
  const { venueId = '' } = await searchParams;

  const admin = createAdminClient();
  const { data: venues } = await admin
    .from('venues')
    .select('id, slug, name')
    .order('name', { ascending: true });

  type ActiveRow = {
    id: string;
    current_bid_cents: number;
    status: string;
    queued_at: string;
    user_id: string;
    songs: { id: string; title: string; artist: string; thumbnail_url: string | null } | { id: string; title: string; artist: string; thumbnail_url: string | null }[] | null;
    profiles: { email: string } | { email: string }[] | null;
  };

  let active: ActiveRow[] = [];
  let history: ActiveRow[] = [];

  if (venueId) {
    const { data: activeData } = await admin
      .from('queue')
      .select(
        `
          id,
          current_bid_cents,
          status,
          queued_at,
          user_id,
          songs:song_id ( id, title, artist, thumbnail_url ),
          profiles:user_id ( email )
        `,
      )
      .eq('venue_id', venueId)
      .in('status', ['queued', 'playing'])
      .order('status', { ascending: false })
      .order('current_bid_cents', { ascending: false })
      .order('queued_at', { ascending: true });
    active = (activeData as ActiveRow[] | null) ?? [];

    const { data: historyData } = await admin
      .from('queue')
      .select(
        `
          id,
          current_bid_cents,
          status,
          queued_at,
          user_id,
          finished_at,
          songs:song_id ( id, title, artist, thumbnail_url ),
          profiles:user_id ( email )
        `,
      )
      .eq('venue_id', venueId)
      .in('status', ['played', 'skipped'])
      .order('finished_at', { ascending: false })
      .limit(100);
    history = (historyData as unknown as ActiveRow[] | null) ?? [];
  }

  const selectedVenue = (venues ?? []).find((v) => v.id === venueId);

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <h1 className="text-2xl font-bold tracking-tight">Queue</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Inspect, skip, or block any song at any venue. Skipping refunds the customer in full.
      </p>

      <form action="/admin/queue" className="mt-6 flex gap-2">
        <select
          name="venueId"
          defaultValue={venueId}
          className="rounded-md border border-input bg-background px-3 py-2 text-sm"
        >
          <option value="">Choose venue…</option>
          {(venues ?? []).map((v) => (
            <option key={v.id} value={v.id}>
              {v.name} ({v.slug})
            </option>
          ))}
        </select>
        <button type="submit" className="rounded-md border px-3 py-2 text-sm">
          Open
        </button>
      </form>

      {selectedVenue && (
        <>
          <section className="mt-10">
            <h2 className="text-lg font-semibold">
              Active queue ·{' '}
              <Link
                href={`/v/${selectedVenue.slug}`}
                className="text-sm font-normal text-muted-foreground underline"
                target="_blank"
              >
                customer view →
              </Link>
            </h2>
            {active.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">Nothing queued or playing.</p>
            ) : (
              <ul className="mt-4 divide-y rounded-md border">
                {active.map((row) => {
                  const song = Array.isArray(row.songs) ? row.songs[0] : row.songs;
                  const profile = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
                  return (
                    <li key={row.id} className="flex items-center gap-3 p-3 text-sm">
                      {song?.thumbnail_url && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={song.thumbnail_url}
                          alt=""
                          className="h-10 w-10 rounded object-cover"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">
                          {song?.title ?? 'Unknown'}{' '}
                          {row.status === 'playing' && (
                            <span className="ml-2 text-xs uppercase tracking-wide text-green-700">live</span>
                          )}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {song?.artist ?? ''} · €{(row.current_bid_cents / 100).toFixed(2)} · {profile?.email ?? 'unknown'}
                        </p>
                      </div>
                      <form action={skipQueueRow} className="flex gap-2">
                        <input type="hidden" name="venueId" value={venueId} />
                        <input type="hidden" name="queueId" value={row.id} />
                        <input
                          type="text"
                          name="reason"
                          placeholder="reason (optional)"
                          className="w-32 rounded-md border border-input bg-background px-2 py-1 text-xs"
                        />
                        <button type="submit" className="text-xs text-destructive underline">
                          Skip + refund
                        </button>
                      </form>
                      {song?.id && (
                        <form action={blockSong}>
                          <input type="hidden" name="venueId" value={venueId} />
                          <input type="hidden" name="songId" value={song.id} />
                          <button
                            type="submit"
                            className="ml-2 text-xs text-muted-foreground underline"
                            title="Block this song at this venue + refund anyone queued"
                          >
                            Block
                          </button>
                        </form>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="mt-10">
            <h2 className="text-lg font-semibold">Recently finished</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Last 100 played + skipped rows, newest first.
            </p>
            {history.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">No history yet.</p>
            ) : (
              <table className="mt-4 w-full text-sm">
                <thead className="text-left text-muted-foreground">
                  <tr>
                    <th className="py-2">When</th>
                    <th>Song</th>
                    <th>Bid</th>
                    <th>Status</th>
                    <th>Bidder</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((row) => {
                    const song = Array.isArray(row.songs) ? row.songs[0] : row.songs;
                    const profile = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
                    const finished = (row as ActiveRow & { finished_at?: string | null }).finished_at;
                    return (
                      <tr key={row.id} className="border-t">
                        <td className="py-2 text-muted-foreground">
                          {finished ? new Date(finished).toLocaleString() : '—'}
                        </td>
                        <td>
                          {song?.title ?? 'Unknown'}
                          <span className="ml-2 text-xs text-muted-foreground">
                            {song?.artist ?? ''}
                          </span>
                        </td>
                        <td>€{(row.current_bid_cents / 100).toFixed(2)}</td>
                        <td>
                          <span
                            className={
                              row.status === 'played'
                                ? 'rounded-full bg-green-100 px-2 py-0.5 text-xs text-green-800'
                                : 'rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900'
                            }
                          >
                            {row.status}
                          </span>
                        </td>
                        <td className="text-muted-foreground">{profile?.email ?? '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </section>
        </>
      )}
    </main>
  );
}
