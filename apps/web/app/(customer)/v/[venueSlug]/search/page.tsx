import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { SearchUI } from '@/components/customer/SearchUI';

export const dynamic = 'force-dynamic';

export default async function SearchPage({
  params,
}: {
  params: Promise<{ venueSlug: string }>;
}) {
  const { venueSlug } = await params;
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
    redirect(`/auth/magic-link?next=${encodeURIComponent(`/v/${venueSlug}/search`)}`);
  }

  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <header className="mb-6 flex items-baseline justify-between">
        <h1 className="text-2xl font-bold tracking-tight">Find a song</h1>
        <Link href={`/v/${venueSlug}`} className="text-sm text-muted-foreground underline">
          ← Back
        </Link>
      </header>

      <SearchUI venueId={venue.id} venueSlug={venue.slug} />
    </main>
  );
}
