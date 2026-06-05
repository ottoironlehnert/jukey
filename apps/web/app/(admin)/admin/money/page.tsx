import { requireAdmin } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

type MoneySummary = {
  period_start: string;
  period_end: string;
  credits_purchased_cents: number;
  bid_spend_cents: number;
  outbid_refunds_cents: number;
  admin_refunds_cents: number;
  net_gross_cents: number;
  unique_bidders: number;
  total_users: number;
  active_venues: number;
};

function periodFor(range: string): { start: Date; end: Date; label: string } {
  const end = new Date();
  const start = new Date(end);
  switch (range) {
    case '24h':
      start.setUTCHours(start.getUTCHours() - 24);
      return { start, end, label: 'Last 24 hours' };
    case '7d':
      start.setUTCDate(start.getUTCDate() - 7);
      return { start, end, label: 'Last 7 days' };
    case '30d':
      start.setUTCDate(start.getUTCDate() - 30);
      return { start, end, label: 'Last 30 days' };
    case 'today':
    default:
      start.setUTCHours(0, 0, 0, 0);
      return { start, end, label: 'Today (UTC)' };
  }
}

export default async function AdminMoneyPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  await requireAdmin();
  const { range = 'today' } = await searchParams;
  const { start, end, label } = periodFor(range);

  const admin = createAdminClient();
  const { data, error } = await admin.rpc('money_summary', {
    p_period_start: start.toISOString(),
    p_period_end: end.toISOString(),
  });

  // Per-venue breakdown for the same period — useful to triage which venue
  // is contributing what.
  const { data: perVenue } = await admin
    .from('transactions')
    .select('venue_id, type, amount_cents, venues:venue_id ( slug, name )')
    .in('type', ['bid_spend', 'outbid_refund'])
    .gte('created_at', start.toISOString())
    .lt('created_at', end.toISOString());

  type Row = {
    venue_id: string;
    type: string;
    amount_cents: number;
    venues: { slug: string; name: string } | { slug: string; name: string }[] | null;
  };

  const byVenue = new Map<string, { slug: string; name: string; gross: number }>();
  for (const t of (perVenue as Row[] | null) ?? []) {
    if (!t.venue_id) continue;
    const v = Array.isArray(t.venues) ? t.venues[0] : t.venues;
    if (!v) continue;
    const existing = byVenue.get(t.venue_id) ?? {
      slug: v.slug,
      name: v.name,
      gross: 0,
    };
    // Both bid_spend (negative) and outbid_refund (positive) reduce net
    // platform-held cents. gross += -amount_cents.
    existing.gross += -t.amount_cents;
    byVenue.set(t.venue_id, existing);
  }
  const venueRows = [...byVenue.entries()].sort((a, b) => b[1].gross - a[1].gross);

  const summary = (data as MoneySummary | null) ?? null;

  return (
    <main className="mx-auto max-w-6xl px-6 py-10">
      <header className="flex items-baseline justify-between">
        <h1 className="text-2xl font-bold tracking-tight">Money</h1>
        <form className="flex gap-2 text-sm" action="/admin/money">
          {[
            { v: 'today', l: 'Today' },
            { v: '24h', l: '24h' },
            { v: '7d', l: '7d' },
            { v: '30d', l: '30d' },
          ].map((opt) => (
            <button
              key={opt.v}
              type="submit"
              name="range"
              value={opt.v}
              className={
                range === opt.v
                  ? 'rounded-md bg-primary px-3 py-1 text-primary-foreground'
                  : 'rounded-md border px-3 py-1'
              }
            >
              {opt.l}
            </button>
          ))}
        </form>
      </header>
      <p className="mt-1 text-sm text-muted-foreground">
        {label} · {start.toISOString()} → {end.toISOString()}
      </p>

      {error && (
        <p className="mt-4 rounded-md border border-destructive bg-destructive/10 p-3 text-sm text-destructive">
          {error.message}
        </p>
      )}

      {summary && (
        <>
          <section className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Card label="Credits purchased" cents={summary.credits_purchased_cents} sub="From Stripe Checkout" />
            <Card label="Bid spend (gross)" cents={summary.bid_spend_cents} sub={`${summary.unique_bidders} unique bidders`} />
            <Card label="Net gross" cents={summary.net_gross_cents} sub="Bid spend minus outbid refunds" emphasise />
          </section>

          <section className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Card label="Outbid refunds" cents={summary.outbid_refunds_cents} sub="Auto-credited to displaced bidders" />
            <Card label="Admin refunds" cents={summary.admin_refunds_cents} sub="Manual credits via /admin/users" />
            <Card label="Active venues" cents={null} raw={String(summary.active_venues)} sub={`${summary.total_users} users total`} />
          </section>

          <section className="mt-10">
            <h2 className="text-lg font-semibold">Per venue (this period)</h2>
            {venueRows.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">No bid activity yet.</p>
            ) : (
              <table className="mt-4 w-full text-sm">
                <thead className="text-left text-muted-foreground">
                  <tr>
                    <th className="py-2">Venue</th>
                    <th>Slug</th>
                    <th className="text-right">Net gross</th>
                  </tr>
                </thead>
                <tbody>
                  {venueRows.map(([id, v]) => (
                    <tr key={id} className="border-t">
                      <td className="py-2">{v.name}</td>
                      <td className="font-mono text-xs">{v.slug}</td>
                      <td className="text-right">€{(v.gross / 100).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          <p className="mt-10 text-xs text-muted-foreground">
            Pilot venues currently retain 100% of their venue share. Once pilot mode flips off,
            non-pilot net gross splits per <code>venues.rev_share_venue</code> and{' '}
            <code>venues.rev_share_bartender</code>.
          </p>
        </>
      )}
    </main>
  );
}

function Card({
  label,
  cents,
  raw,
  sub,
  emphasise = false,
}: {
  label: string;
  cents: number | null;
  raw?: string;
  sub?: string;
  emphasise?: boolean;
}) {
  const value =
    raw !== undefined
      ? raw
      : cents !== null
        ? `€${(cents / 100).toFixed(2)}`
        : '—';
  return (
    <div className={emphasise ? 'rounded-lg border border-primary bg-primary/5 p-5' : 'rounded-lg border p-5'}>
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p>
      {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}
