'use client';

import { useEffect } from 'react';

// The player error boundary auto-resets every 10s. The TV is unattended;
// a permanent error screen is worse than a brief flicker + retry.
export default function PlayerError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Try to log to console for after-the-fact debugging.
    // eslint-disable-next-line no-console
    console.error('[player error boundary]', error);
    const t = window.setTimeout(() => reset(), 10_000);
    return () => window.clearTimeout(t);
  }, [error, reset]);

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 text-center">
      <h1 className="text-2xl font-semibold">Recovering…</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        The player hit an error. We&apos;ll retry automatically in a few seconds.
      </p>
      {error.digest && (
        <p className="mt-4 rounded-md border bg-accent/30 p-2 font-mono text-xs">
          ref: {error.digest}
        </p>
      )}
      <button
        type="button"
        onClick={() => reset()}
        className="mx-auto mt-6 rounded-md bg-primary px-5 py-2 text-sm font-medium text-primary-foreground"
      >
        Retry now
      </button>
    </main>
  );
}
