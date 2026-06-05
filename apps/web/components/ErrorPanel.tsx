'use client';

import { useEffect } from 'react';
import * as Sentry from '@sentry/nextjs';

/**
 * Shared friendly error UI used by Next.js error boundaries. Captures the
 * error to Sentry on mount and exposes the digest / Sentry event id so
 * support can correlate with logs.
 */
export function ErrorPanel({
  error,
  reset,
  scope,
}: {
  error: Error & { digest?: string };
  reset: () => void;
  scope: string;
}) {
  const eventId = useEffect(() => {
    Sentry.captureException(error, {
      tags: { boundary: scope },
      extra: { digest: error.digest },
    });
  }, [error, scope]);
  void eventId;

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 text-center">
      <p className="text-xs uppercase tracking-widest text-muted-foreground">{scope}</p>
      <h1 className="mt-3 text-2xl font-semibold">Something went wrong</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        We&apos;ve been notified and are looking at it. Tap the button below to try again — if
        the same error keeps happening, email{' '}
        <a className="underline" href="mailto:hello@jukey.music">hello@jukey.music</a> with the
        reference below.
      </p>

      {error.digest && (
        <p className="mt-4 rounded-md border bg-secondary/40 p-2 font-mono text-xs">
          ref: {error.digest}
        </p>
      )}

      <button
        type="button"
        onClick={() => reset()}
        className="mx-auto mt-6 rounded-md bg-primary px-5 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
      >
        Try again
      </button>
    </main>
  );
}
