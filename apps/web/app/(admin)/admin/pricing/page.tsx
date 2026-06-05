import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

async function setMultiplier(formData: FormData) {
  'use server';
  await requireAdmin();
  const venueId = String(formData.get('venueId') ?? '');
  const mult = Math.max(0.1, Math.min(5.0, Number(formData.get('learned_multiplier') ?? 1)));
  if (!venueId) return;

  const admin = createAdminClient();
  const { error } = await admin
    .from('venues')
    .update({ learned_multiplier: mult, updated_at: new Date().toISOString() })
    .eq('id', venueId);
  if (error) throw new Error(error.message);

  revalidatePath('/admin/pricing');
}

export default async function AdminPricingPage({
  searchParams,
}: {
  searchParams: Promise<{ venueId?: string }>;
}) {
  await requireAdmin();
  const { venueId = '' } = await searchParams;

  const admin = createAdminClient();
  const { data: venues } = await admin
    .from('venues')
    .select('id, slug, name, base_price_cents, learned_multiplier')
    .order('name', { ascending: true });

  let audit: Array<{
    id: string;
    computed_at: string;
    base_cents: number;
    time_mult: number;
    day_mult: number;
    queue_mult: number;
    venue_baseline: number;
    final_cents: number;
  }> = [];

  if (venueId) {
    const { data } = await admin
      .from('pricing_audit')
      .select('id, computed_at, base_cents, time_mult, day_mult, queue_mult, venue_baseline, final_cents')
      .eq('venue_id', venueId)
      .order('computed_at', { ascending: false })
      .limit(100);
    audit = data ?? [];
  }

  const selected = (venues ?? []).find((v) => v.id === venueId);

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <h1 className="text-2xl font-bold tracking-tight">Pricing</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Inspect the floor-computation history per venue and override the learned multiplier.
        Multipliers above 1.0 push prices up; below 1.0 push them down.
      </p>

      <form action="/admin/pricing" className="mt-6 flex gap-2">
        <select
          name="venueId"
          defaultValue={venueId}
          className="rounded-md border border-input bg-background px-3 py-2 text-sm"
        >
          <option value="">Choose venue…</option>
          {(venues ?? []).map((v) => (
            <option key={v.id} value={v.id}>
              {v.name} ({v.slug}) — base €{(v.base_price_cents / 100).toFixed(2)} · mult{' '}
              {Number(v.learned_multiplier).toFixed(2)}
            </option>
          ))}
        </select>
        <button type="submit" className="rounded-md border px-3 py-2 text-sm">
          Inspect
        </button>
      </form>

      {selected && (
        <section className="mt-8 rounded-lg border p-5">
          <h2 className="text-lg font-semibold">
            {selected.name} <span className="font-mono text-sm text-muted-foreground">/{selected.slug}</span>
          </h2>

          <form action={setMultiplier} className="mt-4 flex items-end gap-3">
            <input type="hidden" name="venueId" value={selected.id} />
            <label className="block">
              <span className="text-xs font-medium">Learned multiplier</span>
              <input
                type="number"
                name="learned_multiplier"
                step={0.05}
                min={0.1}
                max={5}
                defaultValue={Number(selected.learned_multiplier).toFixed(2)}
                className="mt-1 w-32 rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </label>
            <button
              type="submit"
              className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
            >
              Save
            </button>
          </form>

          <h3 className="mt-8 text-sm font-medium text-muted-foreground">
            Pricing audit — last 100 computations
          </h3>
          {audit.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">
              No audit rows yet. The pricing engine writes here as the floor is recomputed.
            </p>
          ) : (
            <table className="mt-2 w-full text-sm">
              <thead className="text-left text-muted-foreground">
                <tr>
                  <th className="py-2">When</th>
                  <th>Base</th>
                  <th>Time ×</th>
                  <th>Day ×</th>
                  <th>Queue ×</th>
                  <th>Venue ×</th>
                  <th>Final</th>
                </tr>
              </thead>
              <tbody>
                {audit.map((r) => (
                  <tr key={r.id} className="border-t">
                    <td className="py-2 text-muted-foreground">
                      {new Date(r.computed_at).toLocaleString()}
                    </td>
                    <td>€{(r.base_cents / 100).toFixed(2)}</td>
                    <td>{Number(r.time_mult).toFixed(2)}</td>
                    <td>{Number(r.day_mult).toFixed(2)}</td>
                    <td>{Number(r.queue_mult).toFixed(2)}</td>
                    <td>{Number(r.venue_baseline).toFixed(2)}</td>
                    <td className="font-medium">€{(r.final_cents / 100).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}
    </main>
  );
}
