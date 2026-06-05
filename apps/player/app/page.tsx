export default function PlayerHome() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 text-center">
      <h1 className="text-2xl font-semibold">Jukey · Player</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        Open <code className="rounded bg-accent px-1 py-0.5 font-mono">/&lt;venue-slug&gt;</code>{' '}
        on this device. The admin can generate a player token under{' '}
        <span className="font-mono">/admin/venues</span> on the main app.
      </p>
    </main>
  );
}
