import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

async function createToken(formData: FormData) {
  'use server';
  await requireAdmin();
  const venueId = String(formData.get('venueId') ?? '');
  const label = String(formData.get('label') ?? '').trim() || undefined;
  if (!venueId) return;

  const admin = createAdminClient();
  const { data, error } = await admin.rpc('generate_player_token', {
    p_venue_id: venueId,
    p_label: label,
  });
  if (error) throw new Error(error.message);

  const token = String(data ?? '');
  const { redirect } = await import('next/navigation');
  redirect(`/admin/players?venueId=${venueId}&newToken=${encodeURIComponent(token)}`);
}

async function revokeToken(formData: FormData) {
  'use server';
  await requireAdmin();
  const tokenId = String(formData.get('tokenId') ?? '');
  const venueId = String(formData.get('venueId') ?? '');
  if (!tokenId) return;

  const admin = createAdminClient();
  const { error } = await admin.rpc('revoke_player_token', { p_token_id: tokenId });
  if (error) throw new Error(error.message);
  revalidatePath(`/admin/players?venueId=${venueId}`);
}

export default async function AdminPlayersPage({
  searchParams,
}: {
  searchParams: Promise<{ venueId?: string; newToken?: string }>;
}) {
  await requireAdmin();
  const { venueId = '', newToken } = await searchParams;

  const admin = createAdminClient();
  const { data: venues } = await admin
    .from('venues')
    .select('id, slug, name')
    .order('name', { ascending: true });

  // Per-venue heartbeat snapshot for the overview table at the top.
  const { data: statuses } = await admin
    .from('venue_player_status')
    .select('venue_id, last_heartbeat_at, state, current_queue_id')
    .order('last_heartbeat_at', { ascending: false });

  type Status = {
    venue_id: string;
    last_heartbeat_at: string | null;
    state: string | null;
    current_queue_id: string | null;
  };
  const statusByVenue = new Map<string, Status>(
    ((statuses as Status[] | null) ?? []).map((s) => [s.venue_id, s]),
  );

  function freshness(lastSeen: string | null): { label: string; cls: string } {
    if (!lastSeen) return { label: 'never seen', cls: 'bg-secondary text-muted-foreground' };
    const ageMs = Date.now() - new Date(lastSeen).getTime();
    const ageMin = Math.round(ageMs / 60_000);
    if (ageMs < 2 * 60_000) return { label: `${Math.max(ageMin, 0)}m`, cls: 'bg-green-100 text-green-800' };
    if (ageMs < 10 * 60_000) return { label: `${ageMin}m`, cls: 'bg-amber-100 text-amber-900' };
    return { label: `${ageMin}m`, cls: 'bg-destructive/20 text-destructive' };
  }

  let tokens: Array<{
    id: string;
    label: string | null;
    is_active: boolean;
    last_seen_at: string | null;
    created_at: string;
  }> = [];
  if (venueId) {
    const { data } = await admin
      .from('player_tokens')
      .select('id, label, is_active, last_seen_at, created_at')
      .eq('venue_id', venueId)
      .order('created_at', { ascending: false });
    tokens = data ?? [];
  }

  const selected = (venues ?? []).find((v) => v.id === venueId);
  const playerOrigin = process.env.NEXT_PUBLIC_PLAYER_URL ?? 'http://localhost:3001';

  return (
    <main className="mx-auto max-w-4xl px-6 py-10">
      <h1 className="text-2xl font-bold tracking-tight">Players</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Heartbeats from every venue, plus token management. Green = seen in the last 2 minutes,
        amber = stale, red = offline.
      </p>

      <section className="mt-6 rounded-lg border">
        <table className="w-full text-sm">
          <thead className="text-left text-muted-foreground">
            <tr>
              <th className="px-4 py-2">Venue</th>
              <th>Last heartbeat</th>
              <th>State</th>
            </tr>
          </thead>
          <tbody>
            {(venues ?? []).map((v) => {
              const s = statusByVenue.get(v.id);
              const f = freshness(s?.last_heartbeat_at ?? null);
              return (
                <tr key={v.id} className="border-t">
                  <td className="px-4 py-2">
                    <span className="font-medium">{v.name}</span>{' '}
                    <span className="font-mono text-xs text-muted-foreground">{v.slug}</span>
                  </td>
                  <td>
                    <span className={`rounded-full px-2 py-0.5 text-xs ${f.cls}`}>{f.label}</span>
                    {s?.last_heartbeat_at && (
                      <span className="ml-2 text-xs text-muted-foreground">
                        {new Date(s.last_heartbeat_at).toLocaleTimeString()}
                      </span>
                    )}
                  </td>
                  <td>
                    <span className="text-xs text-muted-foreground">{s?.state ?? '—'}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <h2 className="mt-10 text-lg font-semibold">Tokens</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Each player device gets its own token. We only store the SHA-256 hash; the raw value is
        shown once at creation.
      </p>

      <form action="/admin/players" className="mt-6 flex gap-2">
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

      {selected && (
        <section className="mt-10 rounded-lg border p-5">
          <h2 className="text-lg font-semibold">
            {selected.name} <span className="font-mono text-sm text-muted-foreground">/{selected.slug}</span>
          </h2>

          {newToken && (
            <div className="mt-4 rounded-md border border-amber-500 bg-amber-50 p-4 text-sm text-amber-900">
              <p className="font-medium">New token — copy now, this is the only time it&apos;s shown.</p>
              <p className="mt-2 break-all font-mono text-base">{newToken}</p>
              <p className="mt-3 text-xs">
                On the player device, open{' '}
                <span className="font-mono">
                  {playerOrigin}/{selected.slug}/setup
                </span>{' '}
                and paste this value.
              </p>
            </div>
          )}

          <form action={createToken} className="mt-6 flex items-end gap-3">
            <input type="hidden" name="venueId" value={selected.id} />
            <label className="block flex-1">
              <span className="text-xs font-medium">Label (e.g. &quot;Main TV&quot;)</span>
              <input
                type="text"
                name="label"
                placeholder="Optional"
                className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </label>
            <button
              type="submit"
              className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
            >
              Generate token
            </button>
          </form>

          <h3 className="mt-8 text-sm font-medium text-muted-foreground">All tokens</h3>
          {tokens.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">None yet.</p>
          ) : (
            <ul className="mt-2 divide-y rounded-md border">
              {tokens.map((t) => (
                <li key={t.id} className="flex items-center justify-between p-3 text-sm">
                  <div>
                    <p className="font-medium">{t.label ?? '(no label)'}</p>
                    <p className="text-xs text-muted-foreground">
                      created {new Date(t.created_at).toLocaleString()} ·{' '}
                      {t.last_seen_at
                        ? `seen ${new Date(t.last_seen_at).toLocaleString()}`
                        : 'never seen'}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={
                        t.is_active
                          ? 'rounded-full bg-green-100 px-2 py-1 text-xs text-green-800'
                          : 'rounded-full bg-secondary px-2 py-1 text-xs text-muted-foreground'
                      }
                    >
                      {t.is_active ? 'Active' : 'Revoked'}
                    </span>
                    {t.is_active && (
                      <form action={revokeToken}>
                        <input type="hidden" name="tokenId" value={t.id} />
                        <input type="hidden" name="venueId" value={selected.id} />
                        <button type="submit" className="text-xs text-destructive underline">
                          Revoke
                        </button>
                      </form>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </main>
  );
}
