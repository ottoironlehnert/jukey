import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

type Breakdown = {
  ok: boolean;
  error?: string;
  gross_cents: number;
  refund_cents: number;
  net_cents: number;
  venue_share_cents: number;
  staff_kickback_cents: number;
  platform_share_cents: number;
  is_pilot: boolean;
  payout_id?: string;
};

async function previewPayout(formData: FormData) {
  'use server';
  await requireAdmin();
  const venueId = String(formData.get('venueId') ?? '');
  const start = String(formData.get('start') ?? '');
  const end = String(formData.get('end') ?? '');
  if (!venueId || !start || !end) return;

  const params = new URLSearchParams({ venueId, start, end });
  // Use a redirect so the breakdown is reflected in URL (refresh-safe).
  const { redirect } = await import('next/navigation');
  redirect(`/admin/payouts?${params.toString()}`);
}

async function commitPayout(formData: FormData) {
  'use server';
  await requireAdmin();
  const venueId = String(formData.get('venueId') ?? '');
  const start = String(formData.get('start') ?? '');
  const end = String(formData.get('end') ?? '');
  if (!venueId || !start || !end) return;

  const admin = createAdminClient();
  const { error } = await admin.rpc('create_payout', {
    p_venue_id: venueId,
    p_period_start: new Date(start).toISOString(),
    p_period_end: new Date(end).toISOString(),
  });
  if (error) throw new Error(error.message);

  revalidatePath('/admin/payouts');
}

async function markPaid(formData: FormData) {
  'use server';
  await requireAdmin();
  const payoutId = String(formData.get('payoutId') ?? '');
  if (!payoutId) return;
  const transferId = String(formData.get('transferId') ?? '').trim() || undefined;
  const admin = createAdminClient();
  await admin.rpc('mark_payout_paid', {
    p_payout_id: payoutId,
    p_stripe_transfer_id: transferId,
  });
  revalidatePath('/admin/payouts');
}

export default async function AdminPayoutsPage({
  searchParams,
}: {
  searchParams: Promise<{ venueId?: string; start?: string; end?: string }>;
}) {
  await requireAdmin();
  const { venueId = '', start = '', end = '' } = await searchParams;

  const admin = createAdminClient();
  const { data: venues } = await admin
    .from('venues')
    .select('id, slug, name, is_pilot, stripe_connect_account_id')
    .order('name', { ascending: true });

  // Compute preview if all three params present.
  let breakdown: Breakdown | null = null;
  if (venueId && start && end) {
    const { data, error } = await admin.rpc('compute_payout', {
      p_venue_id: venueId,
      p_period_start: new Date(start).toISOString(),
      p_period_end: new Date(end).toISOString(),
    });
    if (!error && data) breakdown = data as unknown as Breakdown;
  }

  const { data: pastPayouts } = await admin
    .from('venue_payouts')
    .select(
      `
        id, period_start, period_end,
        gross_cents, venue_share_cents, staff_kickback_cents, platform_share_cents,
        status, paid_at, stripe_transfer_id,
        venues:venue_id ( slug, name )
      `,
    )
    .order('created_at', { ascending: false })
    .limit(40);

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <h1 className="text-2xl font-bold tracking-tight">Payouts</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Generate a payout for any venue over any date range. Step 1 previews the breakdown; step
        2 records it as <code>pending</code>. Run the Stripe Transfer from the dashboard
        separately, then mark it paid here.
      </p>

      <section className="mt-6 rounded-lg border p-5">
        <h2 className="text-lg font-semibold">New payout</h2>
        <form action={previewPayout} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-4">
          <label className="block sm:col-span-2">
            <span className="text-xs font-medium">Venue</span>
            <select
              name="venueId"
              defaultValue={venueId}
              required
              className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            >
              <option value="">Select a venue…</option>
              {(venues ?? []).map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} ({v.slug}){v.is_pilot ? ' · pilot' : ''}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-medium">Start (UTC)</span>
            <input
              type="datetime-local"
              name="start"
              defaultValue={start}
              required
              className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium">End (UTC)</span>
            <input
              type="datetime-local"
              name="end"
              defaultValue={end}
              required
              className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            />
          </label>
          <button
            type="submit"
            className="sm:col-span-4 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            Preview breakdown
          </button>
        </form>

        {breakdown && (
          <div className="mt-6 rounded-md border bg-secondary/40 p-4">
            {!breakdown.ok ? (
              <p className="text-sm text-destructive">Error: {breakdown.error}</p>
            ) : (
              <>
                <p className="text-sm font-medium">Breakdown</p>
                <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
                  <dt className="text-muted-foreground">Gross</dt>
                  <dd>€{(breakdown.gross_cents / 100).toFixed(2)}</dd>
                  <dt className="text-muted-foreground">Outbid refunds</dt>
                  <dd>-€{(breakdown.refund_cents / 100).toFixed(2)}</dd>
                  <dt className="text-muted-foreground">Net</dt>
                  <dd>€{(breakdown.net_cents / 100).toFixed(2)}</dd>
                  <dt className="text-muted-foreground">Venue share</dt>
                  <dd>€{(breakdown.venue_share_cents / 100).toFixed(2)}</dd>
                  <dt className="text-muted-foreground">Staff kickback</dt>
                  <dd>€{(breakdown.staff_kickback_cents / 100).toFixed(2)}</dd>
                  <dt className="text-muted-foreground">Platform share</dt>
                  <dd>€{(breakdown.platform_share_cents / 100).toFixed(2)}</dd>
                </dl>
                {breakdown.is_pilot && (
                  <p className="mt-3 text-xs text-amber-700">
                    Pilot venue — 100% goes to venue.
                  </p>
                )}
                <form action={commitPayout} className="mt-4">
                  <input type="hidden" name="venueId" value={venueId} />
                  <input type="hidden" name="start" value={start} />
                  <input type="hidden" name="end" value={end} />
                  <button
                    type="submit"
                    className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
                  >
                    Record as pending payout
                  </button>
                </form>
              </>
            )}
          </div>
        )}
      </section>

      <section className="mt-10">
        <h2 className="text-lg font-semibold">Recent payouts</h2>
        <table className="mt-4 w-full text-sm">
          <thead className="text-left text-muted-foreground">
            <tr>
              <th className="py-2">Venue</th>
              <th>Period</th>
              <th>Gross</th>
              <th>Venue</th>
              <th>Platform</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {(pastPayouts ?? []).map((p) => {
              const v = Array.isArray(p.venues) ? p.venues[0] : p.venues;
              return (
                <tr key={p.id} className="border-t align-top">
                  <td className="py-2">{v?.slug ?? '—'}</td>
                  <td>
                    {p.period_start.slice(0, 10)} – {p.period_end.slice(0, 10)}
                  </td>
                  <td>€{(p.gross_cents / 100).toFixed(2)}</td>
                  <td>€{(p.venue_share_cents / 100).toFixed(2)}</td>
                  <td>€{(p.platform_share_cents / 100).toFixed(2)}</td>
                  <td>{p.status}</td>
                  <td>
                    {p.status === 'pending' && (
                      <form action={markPaid} className="flex gap-1">
                        <input type="hidden" name="payoutId" value={p.id} />
                        <input
                          type="text"
                          name="transferId"
                          placeholder="tr_..."
                          className="w-32 rounded-md border border-input bg-background px-2 py-1 text-xs"
                        />
                        <button type="submit" className="text-xs underline">
                          Mark paid
                        </button>
                      </form>
                    )}
                    {p.status === 'paid' && p.stripe_transfer_id && (
                      <span className="font-mono text-xs text-muted-foreground">
                        {p.stripe_transfer_id}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </main>
  );
}
