'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

type Props = {
  venueId: string;
  venueSlug: string;
  songExternalId: string;
  minRequired: number;
  maxBidCents: number;
  credits: number;
};

export function BidForm({
  venueId,
  venueSlug,
  songExternalId,
  minRequired,
  maxBidCents,
  credits,
}: Props) {
  const router = useRouter();

  // Slider value is in cents. Clamp into [minRequired, maxBidCents], snapped to 50.
  const initial = Math.min(maxBidCents, Math.max(minRequired, snap50(minRequired)));
  const [bid, setBid] = useState<number>(initial);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sliderMax = Math.max(minRequired, maxBidCents);
  const insufficient = bid > credits;

  async function submit() {
    setError(null);
    if (bid < minRequired) {
      setError(`Minimum bid is €${(minRequired / 100).toFixed(2)}`);
      return;
    }
    if (insufficient) {
      setError('Not enough credits — top up first.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/bids', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ venueId, songExternalId, bidCents: bid }),
      });
      const body = (await res.json()) as {
        ok?: boolean;
        error?: string;
        min_required?: number;
        current_top?: number | null;
      };
      if (!res.ok || body.ok === false) {
        if (body.error === 'insufficient_credits') {
          router.push(`/v/${venueSlug}/wallet?reason=insufficient`);
          return;
        }
        if (body.error === 'below_min_required' && body.min_required) {
          // current_top is non-null when someone else got a bid in first —
          // distinguish "the floor moved" from "you were outbid mid-flight".
          if (body.current_top != null) {
            setError(
              `Someone bid €${(body.current_top / 100).toFixed(2)} a split second before you — bid €${(body.min_required / 100).toFixed(2)} or higher to take the slot.`,
            );
          } else {
            setError(`Bid too low — minimum is €${(body.min_required / 100).toFixed(2)}`);
          }
          setBid(body.min_required);
          return;
        }
        setError(body.error ?? 'bid_failed');
        return;
      }
      router.push(`/v/${venueSlug}`);
      router.refresh();
    } catch (e) {
      // Network failure — surface a recoverable error rather than a stack trace.
      if (e instanceof TypeError && /fetch|network/i.test(e.message)) {
        setError("Couldn't reach the server. Check your connection and try again.");
        return;
      }
      setError(e instanceof Error ? e.message : 'bid_failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mt-8 rounded-2xl border bg-card p-6 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
        Your bid
      </p>
      <p className="mt-2 text-5xl font-bold tabular-nums text-primary">
        €{(bid / 100).toFixed(2)}
      </p>

      <input
        type="range"
        min={minRequired}
        max={sliderMax}
        step={50}
        value={bid}
        onChange={(e) => setBid(Number(e.target.value))}
        className="mt-6 w-full accent-primary"
        aria-label="Bid amount"
      />
      <div className="mt-1 flex justify-between text-xs text-muted-foreground">
        <span>min €{(minRequired / 100).toFixed(2)}</span>
        <span>max €{(sliderMax / 100).toFixed(2)}</span>
      </div>

      {error && (
        <p
          role="alert"
          className="mt-4 rounded-lg border border-destructive bg-destructive/10 p-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={submit}
        disabled={submitting || insufficient || bid < minRequired}
        className="mt-5 w-full rounded-full bg-primary px-4 py-3 text-base font-semibold text-primary-foreground shadow-sm transition hover:scale-[1.01] hover:shadow disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:scale-100"
      >
        {submitting ? 'Placing bid…' : `Bid €${(bid / 100).toFixed(2)}`}
      </button>

      {insufficient && (
        <p className="mt-2 text-center text-xs text-muted-foreground">
          You need €{((bid - credits) / 100).toFixed(2)} more in credits.
        </p>
      )}
    </div>
  );
}

function snap50(cents: number): number {
  return Math.round(cents / 50) * 50;
}
