import { requireAdmin } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

export default async function AdminOverview() {
  await requireAdmin();
  const admin = createAdminClient();

  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);

  const [
    venueCount,
    activeVenueCount,
    profileCount,
    txnsToday,
    txnsAll,
    recentTxns,
  ] = await Promise.all([
    admin.from('venues').select('id', { count: 'exact', head: true }),
    admin.from('venues').select('id', { count: 'exact', head: true }).eq('is_active', true),
    admin.from('profiles').select('id', { count: 'exact', head: true }),
    admin
      .from('transactions')
      .select('amount_cents, type')
      .in('type', ['bid_spend', 'outbid_refund'])
      .gte('created_at', startOfDay.toISOString()),
    admin
      .from('transactions')
      .select('amount_cents, type')
      .in('type', ['bid_spend', 'outbid_refund']),
    admin
      .from('transactions')
      .select(
        `
          id, created_at, type, amount_cents,
          profiles:user_id ( email ),
          venues:venue_id ( slug, name )
        `,
      )
      .order('created_at', { ascending: false })
      .limit(20),
  ]);

  const sumGross = (rows: Array<{ amount_cents: number; type: string }> | null) =>
    (rows ?? []).reduce((acc, r) => acc + -r.amount_cents, 0);

  const todayCents = sumGross(txnsToday.data ?? null);
  const allTimeCents = sumGross(txnsAll.data ?? null);

  return (
    <main className="mx-auto max-w-6xl px-6 py-10">
      <h1 className="text-2xl font-bold tracking-tight">Overview</h1>

      <section className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-4">
        <Card label="Venues" value={String(venueCount.count ?? 0)} sub={`${activeVenueCount.count ?? 0} active`} />
        <Card label="Users" value={String(profileCount.count ?? 0)} />
        <Card label="Today (gross)" value={`€${(todayCents / 100).toFixed(2)}`} />
        <Card label="All-time (gross)" value={`€${(allTimeCents / 100).toFixed(2)}`} />
      </section>

      <section className="mt-8">
        <h2 className="text-lg font-semibold">Recent activity</h2>
        <table className="mt-4 w-full text-sm">
          <thead className="text-left text-muted-foreground">
            <tr>
              <th className="py-2">When</th>
              <th>Type</th>
              <th>Amount</th>
              <th>User</th>
              <th>Venue</th>
            </tr>
          </thead>
          <tbody>
            {(recentTxns.data ?? []).map((t) => {
              const p = t.profiles as { email?: string } | { email?: string }[] | null;
              const v = t.venues as { slug?: string; name?: string } | { slug?: string; name?: string }[] | null;
              const profile = Array.isArray(p) ? p[0] : p;
              const venue = Array.isArray(v) ? v[0] : v;
              return (
                <tr key={t.id} className="border-t">
                  <td className="py-2 text-muted-foreground">
                    {new Date(t.created_at).toLocaleString()}
                  </td>
                  <td>{t.type}</td>
                  <td className={t.amount_cents < 0 ? 'text-foreground' : 'text-green-700'}>
                    €{(t.amount_cents / 100).toFixed(2)}
                  </td>
                  <td className="text-muted-foreground">{profile?.email ?? '—'}</td>
                  <td className="text-muted-foreground">{venue?.slug ?? '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </main>
  );
}

function Card({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-lg border p-5">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p>
      {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}
