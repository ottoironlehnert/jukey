import { StatusPanel } from '@/components/StatusPanel';

export const dynamic = 'force-dynamic';

export default function StatusPage() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-12">
      <h1 className="text-2xl font-bold tracking-tight">System status</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Real-time health probes against the services Jukey depends on. Auto-refreshes every
        30 seconds.
      </p>
      <StatusPanel />
    </main>
  );
}
