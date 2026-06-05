'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';

type SearchResult = {
  id: string;
  external_id: string;
  title: string;
  artist: string;
  duration_seconds: number;
  thumbnail_url: string | null;
};

export function SearchUI({ venueId, venueSlug }: { venueId: string; venueSlug: string }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Debounce the query string by 350ms before firing a fetch.
  const trimmed = query.trim();
  const debounced = useDebounced(trimmed, 350);

  useEffect(() => {
    if (debounced.length < 2) {
      setResults([]);
      setStatus('idle');
      setError(null);
      return;
    }

    // Cancel any in-flight request — debounce protects against rapid typing
    // but a slow network can still produce out-of-order responses.
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setStatus('loading');
    setError(null);

    const url = `/api/search?q=${encodeURIComponent(debounced)}&venueId=${venueId}`;
    fetch(url, { signal: ctrl.signal })
      .then(async (res) => {
        const body = (await res.json()) as { results?: SearchResult[]; error?: string };
        if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
        setResults(body.results ?? []);
        setStatus('idle');
      })
      .catch((e: unknown) => {
        if (e instanceof DOMException && e.name === 'AbortError') return;
        setError(e instanceof Error ? e.message : 'search_failed');
        setStatus('error');
      });

    return () => ctrl.abort();
  }, [debounced, venueId]);

  return (
    <div>
      <input
        type="search"
        autoFocus
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search YouTube — song, artist, album"
        className="w-full rounded-md border border-input bg-background px-4 py-3 text-base"
      />

      <div className="mt-2 h-5 text-xs text-muted-foreground">
        {status === 'loading' && 'Searching…'}
        {status === 'error' && <span className="text-destructive">{error}</span>}
      </div>

      {query.trim().length === 0 && status === 'idle' && (
        <div className="mt-2 rounded-lg border border-dashed bg-secondary/30 p-5 text-sm">
          <p className="font-medium">What do you want to hear?</p>
          <p className="mt-1 text-muted-foreground">
            Type a song, artist, or vibe. Anything on YouTube is fair game — some bars block
            certain artists, you&apos;ll see if so.
          </p>
        </div>
      )}

      {query.trim().length >= 2 && status === 'idle' && results.length === 0 && !error && (
        <p className="mt-4 text-center text-sm text-muted-foreground">
          Nothing on YouTube matches that. Try a different spelling, or pick a related song.
        </p>
      )}

      <ol className="mt-2 space-y-2">
        {results.map((r) => (
          <li key={r.external_id}>
            <Link
              href={`/v/${venueSlug}/bid/${encodeURIComponent(r.external_id)}`}
              className="flex items-center gap-3 rounded-md border p-3 transition hover:bg-accent"
            >
              {r.thumbnail_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={r.thumbnail_url} alt="" className="h-12 w-12 rounded object-cover" />
              ) : (
                <div className="h-12 w-12 rounded bg-muted" />
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{r.title}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {r.artist} · {formatDuration(r.duration_seconds)}
                </p>
              </div>
              <span className="rounded-md bg-primary px-3 py-1 text-xs font-medium text-primary-foreground">
                Bid
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return useMemo(() => v, [v]);
}

function formatDuration(seconds: number): string {
  if (!seconds) return '';
  const m = Math.floor(seconds / 60);
  const s = String(seconds % 60).padStart(2, '0');
  return `${m}:${s}`;
}
