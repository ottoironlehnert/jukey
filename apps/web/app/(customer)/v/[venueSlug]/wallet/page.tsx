import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { CREDIT_BUNDLES } from '@bidly/shared/schemas';
import { createClient } from '@/lib/supabase/server';
import { BundleButtons } from '@/components/customer/BundleButtons';

export const dynamic = 'force-dynamic';

export default async function WalletPage({
  params,
  searchParams,
}: {
  params: Promise<{ venueSlug: string }>;
  searchParams: Promise<{ purchase?: string; reason?: string }>;
}) {
  const { venueSlug } = await params;
  const { purchase, reason } = await searchParams;

  const supabase = await createClient();
  const { data: venue } = await supabase
    .from('venues')
    .select('id, slug, name')
    .eq('slug', venueSlug)
    .eq('is_active', true)
    .maybeSingle();
  if (!venue) notFound();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect(`/auth/magic-link?next=${encodeURIComponent(`/v/${venueSlug}/wallet`)}`);
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('credit_balance_cents')
    .eq('id', user.id)
    .maybeSingle();
  const credits = profile?.credit_balance_cents ?? 0;

  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <header className="mb-6 flex items-baseline justify-between">
        <h1 className="text-2xl font-bold tracking-tight">Wallet</h1>
        <Link href={`/v/${venueSlug}`} className="text-sm text-muted-foreground underline">
          ← Back
        </Link>
      </header>

      <section className="rounded-lg border bg-secondary/40 p-5">
        <p className="text-sm text-muted-foreground">Your balance</p>
        <p className="text-3xl font-semibold">€{(credits / 100).toFixed(2)}</p>
      </section>

      {purchase === 'success' && (
        <p className="mt-4 rounded-md border border-green-500 bg-green-50 p-3 text-sm text-green-800">
          Payment received. Credits arrive within a few seconds — refresh if you don&apos;t see them
          yet.
        </p>
      )}
      {purchase === 'cancelled' && (
        <p className="mt-4 rounded-md border bg-secondary p-3 text-sm">
          Purchase cancelled. No charge was made.
        </p>
      )}
      {reason === 'insufficient' && (
        <p className="mt-4 rounded-md border border-amber-500 bg-amber-50 p-3 text-sm text-amber-900">
          You didn&apos;t have enough credits for that bid. Top up below.
        </p>
      )}

      <h2 className="mt-8 text-lg font-semibold">Top up</h2>
      <BundleButtons venueSlug={venue.slug} bundles={[...CREDIT_BUNDLES]} />

      <p className="mt-6 text-xs text-muted-foreground">
        Payments processed by Stripe. Credits never expire.
      </p>
    </main>
  );
}
