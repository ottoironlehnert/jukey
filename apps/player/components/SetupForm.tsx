'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

export function SetupForm({
  venueSlug,
  initialError,
}: {
  venueSlug: string;
  initialError: string | null;
}) {
  const router = useRouter();
  const [token, setToken] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(initialError);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/player/setup', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token: token.trim(), venueSlug }),
      });
      const body = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !body.ok) {
        setError(body.error ?? 'setup_failed');
        return;
      }
      router.push(`/${venueSlug}`);
      router.refresh();
    } catch (err) {
      if (err instanceof TypeError && /fetch|network/i.test(err.message)) {
        setError("Couldn't reach the server. Check the bar's wifi and try again.");
      } else {
        setError(err instanceof Error ? err.message : 'setup_failed');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-8 space-y-4 text-left">
      <label className="block">
        <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Token
        </span>
        <input
          type="text"
          autoFocus
          required
          value={token}
          onChange={(e) => setToken(e.target.value)}
          autoComplete="off"
          className="mt-1 w-full rounded-md border border-border bg-accent px-3 py-2 font-mono text-sm"
        />
      </label>

      {error && (
        <p className="rounded-md border border-destructive bg-destructive/20 p-3 text-sm">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={submitting || !token.trim()}
        className="w-full rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
      >
        {submitting ? 'Pairing…' : 'Pair device'}
      </button>
    </form>
  );
}
