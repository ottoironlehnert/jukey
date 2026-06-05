'use client';

import { useEffect, useState } from 'react';

type Check = { name: string; ok: boolean; ms: number; detail?: string };
type Status = {
  ok: boolean;
  version: string;
  env: string;
  checked_at: string;
  checks: Check[];
};

export function StatusPanel() {
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function fetchStatus() {
      try {
        const res = await fetch('/api/status', { cache: 'no-store' });
        const body = (await res.json()) as Status;
        if (!cancelled) {
          setStatus(body);
          setError(null);
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'probe_failed');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void fetchStatus();
    const id = window.setInterval(fetchStatus, 30_000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, []);

  if (loading && !status) {
    return <p className="mt-8 text-sm text-muted-foreground">Probing…</p>;
  }

  if (error || !status) {
    return (
      <div className="mt-8 rounded-md border border-destructive bg-destructive/10 p-4 text-sm">
        Could not reach the status endpoint: {error ?? 'no response'}.
      </div>
    );
  }

  return (
    <div className="mt-8 space-y-4">
      <div
        className={
          status.ok
            ? 'rounded-lg border border-green-500 bg-green-50 p-4'
            : 'rounded-lg border border-destructive bg-destructive/10 p-4'
        }
      >
        <p className="text-base font-semibold">
          {status.ok ? 'All systems operational' : 'Degraded — see below'}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {status.env} · build {status.version} · last probed{' '}
          {new Date(status.checked_at).toLocaleTimeString()}
        </p>
      </div>

      <ul className="divide-y rounded-md border">
        {status.checks.map((c) => (
          <li key={c.name} className="flex items-center justify-between p-3 text-sm">
            <div className="flex items-center gap-3">
              <span
                className={
                  c.ok
                    ? 'inline-block h-2 w-2 rounded-full bg-green-500'
                    : 'inline-block h-2 w-2 rounded-full bg-destructive'
                }
                aria-hidden
              />
              <span className="font-medium capitalize">{c.name}</span>
              {c.detail && (
                <span className="text-xs text-muted-foreground">— {c.detail}</span>
              )}
            </div>
            <span className="text-xs text-muted-foreground">{c.ms}ms</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
