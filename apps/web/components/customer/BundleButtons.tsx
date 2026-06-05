'use client';

import { useState } from 'react';

type Bundle = { priceCents: number; creditsCents: number; label: string };

export function BundleButtons({ venueSlug, bundles }: { venueSlug: string; bundles: Bundle[] }) {
  const [loadingPrice, setLoadingPrice] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function buy(priceCents: number) {
    setError(null);
    setLoadingPrice(priceCents);
    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ priceCents, venueSlug }),
      });
      const body = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !body.url) {
        setError(body.error ?? 'checkout_failed');
        return;
      }
      window.location.href = body.url;
    } catch (e) {
      if (e instanceof TypeError && /fetch|network/i.test(e.message)) {
        setError("Couldn't reach the server. Check your connection and try again.");
      } else {
        setError(e instanceof Error ? e.message : 'checkout_failed');
      }
    } finally {
      setLoadingPrice(null);
    }
  }

  return (
    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
      {bundles.map((b) => (
        <button
          key={b.priceCents}
          type="button"
          onClick={() => buy(b.priceCents)}
          disabled={loadingPrice !== null}
          className="rounded-lg border p-4 text-left transition hover:bg-accent disabled:opacity-50"
        >
          <p className="text-base font-semibold">€{(b.priceCents / 100).toFixed(2)}</p>
          <p className="text-xs text-muted-foreground">{b.label}</p>
          {b.creditsCents > b.priceCents && (
            <p className="mt-1 text-xs text-green-700">
              +€{((b.creditsCents - b.priceCents) / 100).toFixed(2)} bonus
            </p>
          )}
          {loadingPrice === b.priceCents && (
            <p className="mt-2 text-xs text-muted-foreground">Redirecting to Stripe…</p>
          )}
        </button>
      ))}
      {error && (
        <p className="sm:col-span-2 rounded-md border border-destructive bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
