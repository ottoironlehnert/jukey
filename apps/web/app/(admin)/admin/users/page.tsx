import Link from 'next/link';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

async function issueRefund(formData: FormData) {
  'use server';
  await requireAdmin();
  const userId = String(formData.get('userId'));
  const amountCents = Math.max(0, Math.floor(Number(formData.get('amountCents') ?? 0)));
  const reason = String(formData.get('reason') ?? '').trim() || 'admin_refund';
  if (!userId || amountCents <= 0) return;

  const admin = createAdminClient();
  const { error } = await admin.rpc('admin_refund', {
    p_user_id: userId,
    p_amount_cents: amountCents,
    p_reason: reason,
  });
  if (error) throw new Error(error.message);
  revalidatePath(`/admin/users?id=${userId}`);
}

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; id?: string; reconcile?: string }>;
}) {
  await requireAdmin();
  const { q = '', id = '', reconcile } = await searchParams;

  const admin = createAdminClient();
  const matches = q.trim().length > 0
    ? (
        await admin
          .from('profiles')
          .select('id, email, display_name, credit_balance_cents, created_at')
          .ilike('email', `%${q.trim()}%`)
          .limit(20)
      ).data ?? []
    : [];

  let selected: typeof matches[number] | null = null;
  let txns: Array<{
    id: string;
    type: string;
    amount_cents: number;
    created_at: string;
    venues: { slug: string } | { slug: string }[] | null;
  }> = [];
  type Reconciliation = {
    ok: boolean;
    expected_cents: number;
    actual_cents: number;
    drift_cents: number;
  };
  let reconciliation: Reconciliation | null = null;
  if (id) {
    const { data } = await admin
      .from('profiles')
      .select('id, email, display_name, credit_balance_cents, created_at')
      .eq('id', id)
      .maybeSingle();
    selected = data ?? null;

    if (selected) {
      const { data: t } = await admin
        .from('transactions')
        .select('id, type, amount_cents, created_at, venues:venue_id ( slug )')
        .eq('user_id', selected.id)
        .order('created_at', { ascending: false })
        .limit(50);
      txns = (t ?? []) as typeof txns;

      if (reconcile === '1') {
        const { data: r } = await admin.rpc('reconcile_user_balance', { p_user_id: selected.id });
        reconciliation = (r as Reconciliation | null) ?? null;
      }
    }
  }

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <h1 className="text-2xl font-bold tracking-tight">Users</h1>

      <form action="/admin/users" className="mt-6 flex gap-2">
        <input
          type="text"
          name="q"
          defaultValue={q}
          placeholder="Search by email…"
          className="flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm"
        />
        <button type="submit" className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">
          Search
        </button>
      </form>

      {q && matches.length === 0 && (
        <p className="mt-4 text-sm text-muted-foreground">No matches.</p>
      )}

      {matches.length > 0 && (
        <ul className="mt-6 divide-y rounded-md border">
          {matches.map((m) => (
            <li key={m.id} className="flex items-center justify-between p-3 text-sm">
              <div>
                <p className="font-medium">{m.email}</p>
                <p className="text-xs text-muted-foreground">
                  €{(m.credit_balance_cents / 100).toFixed(2)} · joined{' '}
                  {new Date(m.created_at).toLocaleDateString()}
                </p>
              </div>
              <Link
                href={`/admin/users?id=${m.id}${q ? `&q=${encodeURIComponent(q)}` : ''}`}
                className="text-xs underline"
              >
                Open
              </Link>
            </li>
          ))}
        </ul>
      )}

      {selected && (
        <section className="mt-10 rounded-lg border p-5">
          <div className="flex items-baseline justify-between">
            <div>
              <h2 className="text-lg font-semibold">{selected.email}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Balance: €{(selected.credit_balance_cents / 100).toFixed(2)} · ID{' '}
                <span className="font-mono">{selected.id}</span>
              </p>
            </div>
            <Link
              href={`/admin/users?id=${selected.id}&reconcile=1${q ? `&q=${encodeURIComponent(q)}` : ''}`}
              className="rounded-md border px-3 py-1 text-xs"
            >
              Reconcile balance
            </Link>
          </div>

          {reconciliation && (
            <div
              className={
                reconciliation.ok
                  ? 'mt-4 rounded-md border border-green-500 bg-green-50 p-3 text-sm text-green-900'
                  : 'mt-4 rounded-md border border-destructive bg-destructive/10 p-3 text-sm text-destructive'
              }
            >
              <p className="font-medium">
                {reconciliation.ok ? 'Balance matches transactions.' : 'Drift detected — investigate.'}
              </p>
              <p className="mt-1 text-xs">
                Expected from transactions: €{(reconciliation.expected_cents / 100).toFixed(2)} ·
                Actual on profile: €{(reconciliation.actual_cents / 100).toFixed(2)} · Drift: €
                {(reconciliation.drift_cents / 100).toFixed(2)}
              </p>
            </div>
          )}

          <form action={issueRefund} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-4">
            <input type="hidden" name="userId" value={selected.id} />
            <label className="block sm:col-span-1">
              <span className="text-xs font-medium">Amount (cents)</span>
              <input
                type="number"
                name="amountCents"
                min={50}
                step={50}
                required
                className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </label>
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium">Reason</span>
              <input
                type="text"
                name="reason"
                placeholder="e.g. song never played, customer complaint"
                className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </label>
            <button
              type="submit"
              className="self-end rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
            >
              Refund
            </button>
          </form>

          <h3 className="mt-8 text-sm font-medium text-muted-foreground">
            Recent transactions
          </h3>
          <table className="mt-2 w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="py-2">When</th>
                <th>Type</th>
                <th>Amount</th>
                <th>Venue</th>
              </tr>
            </thead>
            <tbody>
              {txns.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-2 text-muted-foreground">
                    No transactions yet.
                  </td>
                </tr>
              )}
              {txns.map((t) => {
                const v = Array.isArray(t.venues) ? t.venues[0] : t.venues;
                return (
                  <tr key={t.id} className="border-t">
                    <td className="py-2 text-muted-foreground">
                      {new Date(t.created_at).toLocaleString()}
                    </td>
                    <td>{t.type}</td>
                    <td className={t.amount_cents < 0 ? '' : 'text-green-700'}>
                      €{(t.amount_cents / 100).toFixed(2)}
                    </td>
                    <td className="text-muted-foreground">{v?.slug ?? '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}
    </main>
  );
}
