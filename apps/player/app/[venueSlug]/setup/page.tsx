import { SetupForm } from '@/components/SetupForm';

export const dynamic = 'force-dynamic';

export default async function PlayerSetupPage({
  params,
  searchParams,
}: {
  params: Promise<{ venueSlug: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { venueSlug } = await params;
  const { error } = await searchParams;

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 text-center">
      <h1 className="text-2xl font-semibold">Pair this device</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Paste the player token for{' '}
        <span className="font-mono">/{venueSlug}</span>.
      </p>
      <SetupForm venueSlug={venueSlug} initialError={error ?? null} />
    </main>
  );
}
