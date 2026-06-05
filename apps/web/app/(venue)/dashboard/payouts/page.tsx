import { resolveDashboardVenue } from '@/lib/venue';
import { createAdminClient } from '@/lib/supabase/admin';
import { stripe } from '@/lib/stripe';
import { ConnectButton } from '@/components/venue/ConnectButton';

export const dynamic = 'force-dynamic';

export default async function PayoutsPage({
  searchParams,
}: {
  searchParams: Promise<{ connect?: string }>;
}) {
  const { connect } = await searchParams;
  const { venueId } = await resolveDashboardVenue();
  const admin = createAdminClient();

  const { data: venue } = await admin
    .from('venues')
    .select('id, name, stripe_connect_account_id, is_pilot, rev_share_venue')
    .eq('id', venueId)
    .maybeSingle();

  let connectStatus: 'none' | 'pending' | 'ready' = 'none';
  if (venue?.stripe_connect_account_id) {
    try {
      const acct = await stripe().accounts.retrieve(venue.stripe_connect_account_id);
      connectStatus = acct.charges_enabled && acct.payouts_enabled ? 'ready' : 'pending';
    } catch {
      connectStatus = 'pending';
    }
  }

  const { data: payouts } = await admin
    .from('venue_payouts')
    .select('id, period_start, period_end, gross_cents, venue_share_cents, status, paid_at')
    .eq('venue_id', venueId)
    .order('period_start', { ascending: false });

  return (
    <main className="mx-auto max-w-4xl px-6 py-10">
      <h1 className="text-2xl font-bold tracking-tight">Payouts</h1>

      <section className="mt-6 rounded-lg border p-5">
        <h2 className="text-lg font-semibold">Bank account</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Connect a Stripe Express account so we can transfer your share automatically.
        </p>

        {connect === 'done' && (
          <p className="mt-3 rounded-md border border-green-500 bg-green-50 p-3 text-sm text-green-800">
            Stripe says it&apos;s done. If the status below still says &quot;pending&quot;, give it a
            minute and refresh.
          </p>
        )}

        <div className="mt-4 flex items-center justify-between">
          <span
            className={
              connectStatus === 'ready'
                ? 'rounded-full bg-green-100 px-3 py-1 text-xs font-medium text-green-800'
                : connectStatus === 'pending'
                  ? 'rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-800'
                  : 'rounded-full bg-secondary px-3 py-1 text-xs font-medium text-muted-foreground'
            }
          >
            {connectStatus === 'ready'
              ? 'Connected'
              : connectStatus === 'pending'
                ? 'Onboarding pending'
                : 'Not connected'}
          </span>
          <ConnectButton venueId={venueId} status={connectStatus} />
        </div>

        {venue?.is_pilot && (
          <p className="mt-4 text-xs text-muted-foreground">
            You&apos;re on the free pilot — payouts skip our cut entirely.
          </p>
        )}
      </section>

      <section className="mt-8">
        <h2 className="text-lg font-semibold">Past payouts</h2>
        {!payouts || payouts.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">
            None yet — payouts are created by an admin once your Connect account is verified.
          </p>
        ) : (
          <table className="mt-4 w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="py-2">Period</th>
                <th>Gross</th>
                <th>Your share</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {payouts.map((p) => (
                <tr key={p.id} className="border-t">
                  <td className="py-2">
                    {p.period_start.slice(0, 10)} – {p.period_end.slice(0, 10)}
                  </td>
                  <td>€{(p.gross_cents / 100).toFixed(2)}</td>
                  <td>€{(p.venue_share_cents / 100).toFixed(2)}</td>
                  <td>{p.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </main>
  );
}
