export default async function QueuePage({
  params,
}: {
  params: Promise<{ venueSlug: string }>;
}) {
  const { venueSlug } = await params;
  return (
    <main className="mx-auto max-w-2xl px-6 py-12">
      <h1 className="text-3xl font-bold tracking-tight">Queue · {venueSlug}</h1>
      <p className="mt-4 text-muted-foreground">(customer) /v/{venueSlug}/queue — hello world.</p>
    </main>
  );
}
