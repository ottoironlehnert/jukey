'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { cn } from '@/lib/utils';
import { AudioTestButton } from '@/components/AudioTestButton';

type CurrentSong = {
  queue_id: string;
  song_external_id: string;
  title: string;
  artist: string;
  duration_seconds: number;
  thumbnail_url: string | null;
  current_bid_cents: number;
};

type QueueItem = {
  id: string;
  current_bid_cents: number;
  status: string;
  song: { title: string; artist: string; thumbnail_url: string | null } | null;
};

type ClaimResponse =
  | { ok: true; idle: true }
  | { ok: true; already_playing?: boolean } & CurrentSong
  | { ok: false; error?: string };

// YouTube IFrame Player API types (just what we use).
type YTPlayer = {
  loadVideoById: (id: string) => void;
  playVideo: () => void;
  stopVideo: () => void;
  destroy: () => void;
};

declare global {
  interface Window {
    YT?: {
      Player: new (
        el: HTMLElement | string,
        config: {
          height?: string | number;
          width?: string | number;
          videoId?: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (e: { target: YTPlayer }) => void;
            onStateChange?: (e: { data: number; target: YTPlayer }) => void;
            onError?: (e: { data: number }) => void;
          };
        },
      ) => YTPlayer;
      PlayerState: { ENDED: 0; PLAYING: 1; PAUSED: 2; BUFFERING: 3; CUED: 5 };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

const YT_STATE_ENDED = 0;

export function PlayerView({
  venueId,
  venueSlug,
  venueName,
  tvMode,
}: {
  venueId: string;
  venueSlug: string;
  venueName: string;
  tvMode: boolean;
}) {
  const [started, setStarted] = useState(false);
  const [current, setCurrent] = useState<CurrentSong | null>(null);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [ytReady, setYtReady] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  // Track which video the YT player is showing so we don't reload on identical bids.
  const loadedVideoRef = useRef<string | null>(null);
  const currentRef = useRef<CurrentSong | null>(null);
  currentRef.current = current;

  // -------- YouTube IFrame API bootstrap --------
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.YT && window.YT.Player) {
      setYtReady(true);
      return;
    }
    // Inject the script tag exactly once.
    const existing = document.querySelector('script[data-yt-iframe-api]');
    if (!existing) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      tag.dataset.ytIframeApi = '1';
      document.head.appendChild(tag);
    }
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      setYtReady(true);
    };
  }, []);

  // -------- Create the player instance once YT is ready and user clicked Start --------
  useEffect(() => {
    if (!ytReady || !started) return;
    if (playerRef.current || !containerRef.current) return;
    if (!window.YT) return;

    playerRef.current = new window.YT.Player(containerRef.current, {
      height: '100%',
      width: '100%',
      playerVars: {
        autoplay: 1,
        controls: tvMode ? 0 : 1,
        modestbranding: 1,
        rel: 0,
        playsinline: 1,
      },
      events: {
        onReady: () => {
          // If a song was already claimed before YT was ready, load it now.
          const c = currentRef.current;
          if (c) {
            playerRef.current?.loadVideoById(c.song_external_id);
            loadedVideoRef.current = c.song_external_id;
          }
        },
        onStateChange: (e) => {
          if (e.data === YT_STATE_ENDED) {
            void onSongEnded();
          }
        },
        onError: () => {
          // YT can't play this (geo-block, removed, age-restricted).
          // Skip + advance so we don't lock the bar on a dead video.
          void onSongEnded({ skip: true });
        },
      },
    });

    return () => {
      playerRef.current?.destroy();
      playerRef.current = null;
      loadedVideoRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ytReady, started, tvMode]);

  // -------- API helpers --------
  const claimNext = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch('/api/player/claim-next', { method: 'POST' });
      const body = (await res.json()) as ClaimResponse;
      if (!res.ok || body.ok === false) {
        setError((body as { error?: string }).error ?? 'claim_failed');
        return;
      }
      if ('idle' in body && body.idle) {
        setCurrent(null);
        // Stop video if one is playing.
        playerRef.current?.stopVideo();
        loadedVideoRef.current = null;
        return;
      }
      const song = body as CurrentSong;
      setCurrent(song);
      if (playerRef.current && loadedVideoRef.current !== song.song_external_id) {
        playerRef.current.loadVideoById(song.song_external_id);
        loadedVideoRef.current = song.song_external_id;
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'claim_failed');
    }
  }, []);

  const complete = useCallback(async (queueId: string) => {
    await fetch('/api/player/complete', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ queueId }),
    });
  }, []);

  const onSongEnded = useCallback(
    async (opts: { skip?: boolean } = {}) => {
      const playing = currentRef.current;
      if (playing) {
        await complete(playing.queue_id);
      }
      // Skip path: same effect as natural end — just claim the next.
      void opts;
      await claimNext();
    },
    [complete, claimNext],
  );

  // -------- Realtime subscription --------
  useEffect(() => {
    const supabase = createClient();

    const refreshQueueList = async () => {
      const { data } = await supabase
        .from('queue')
        .select(
          `
            id,
            current_bid_cents,
            status,
            songs:song_id ( title, artist, thumbnail_url )
          `,
        )
        .eq('venue_id', venueId)
        .in('status', ['queued', 'playing'])
        .order('status', { ascending: false })
        .order('current_bid_cents', { ascending: false })
        .order('queued_at', { ascending: true })
        .limit(8);

      if (!data) return;
      setQueue(
        data.map((row) => {
          const s = row.songs as
            | { title: string; artist: string; thumbnail_url: string | null }
            | { title: string; artist: string; thumbnail_url: string | null }[]
            | null;
          const song = Array.isArray(s) ? (s[0] ?? null) : (s ?? null);
          return {
            id: row.id,
            current_bid_cents: row.current_bid_cents,
            status: row.status,
            song,
          };
        }),
      );
    };

    void refreshQueueList();

    const channel = supabase
      .channel(`player:queue:${venueId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'queue',
          filter: `venue_id=eq.${venueId}`,
        },
        () => {
          void refreshQueueList();
          // If we're idle and a new song hits the queue, pick it up.
          if (!currentRef.current && started) {
            void claimNext();
          }
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [venueId, started, claimNext]);

  // -------- Heartbeat every 30s --------
  useEffect(() => {
    if (!started) return;
    const tick = () => {
      const c = currentRef.current;
      void fetch('/api/player/heartbeat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          state: c ? 'playing' : 'idle',
          currentQueueId: c?.queue_id ?? null,
        }),
      });
    };
    tick();
    const id = window.setInterval(tick, 30_000);
    return () => window.clearInterval(id);
  }, [started]);

  // -------- Render --------
  if (!started) {
    return (
      <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center px-6 text-center">
        <p className="text-xs uppercase tracking-widest text-muted-foreground">
          Jukey · Player
        </p>
        <h1 className="mt-3 text-4xl font-bold tracking-tight">{venueName}</h1>
        <p className="mt-4 text-sm text-muted-foreground">
          Tap once to unlock the audio. The player will then keep playing the top bid
          automatically.
        </p>
        <button
          type="button"
          onClick={() => {
            setStarted(true);
            void claimNext();
          }}
          className="mx-auto mt-10 rounded-md bg-primary px-8 py-4 text-lg font-semibold text-primary-foreground"
        >
          Start the night
        </button>

        <div className="mt-6 flex justify-center">
          <AudioTestButton />
        </div>

        <p className="mt-10 text-xs text-muted-foreground">
          For the patron-facing screen, open{' '}
          <code className="rounded bg-accent px-1 py-0.5 font-mono">
            /{venueSlug}?display=tv
          </code>
          .
        </p>
      </main>
    );
  }

  return (
    <main
      className={cn(
        'min-h-screen',
        tvMode ? 'p-0' : 'mx-auto max-w-6xl px-6 py-6',
      )}
    >
      {!tvMode && (
        <header className="mb-6 flex items-baseline justify-between gap-3">
          <h1 className="text-lg font-semibold">
            {venueName} <span className="text-muted-foreground">· player</span>
          </h1>
          <div className="flex items-center gap-2">
            <AudioTestButton />
            {error && (
              <span className="rounded-md border border-destructive bg-destructive/20 px-2 py-1 text-xs">
                {error}
              </span>
            )}
          </div>
        </header>
      )}

      <div className={cn('grid gap-6', tvMode ? 'grid-cols-3 p-4' : 'grid-cols-1 lg:grid-cols-3')}>
        <section className={cn(tvMode ? 'col-span-2' : 'lg:col-span-2')}>
          <div className="aspect-video w-full overflow-hidden rounded-lg bg-black">
            <div ref={containerRef} className="h-full w-full" />
            {!current && (
              <div className="flex h-full items-center justify-center p-10 text-center">
                <div>
                  <p className="text-2xl font-semibold">Bid to play next</p>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Scan the QR at your table, pick a song, outbid the room.
                  </p>
                </div>
              </div>
            )}
          </div>

          {current && (
            <div className="mt-4">
              <p className="text-xs uppercase tracking-widest text-muted-foreground">
                Now playing
              </p>
              <p className={cn('mt-1 font-semibold', tvMode ? 'text-3xl' : 'text-xl')}>
                {current.title}
              </p>
              <p className="text-muted-foreground">{current.artist}</p>
              <p className="mt-2 text-xs text-muted-foreground">
                Top bid €{(current.current_bid_cents / 100).toFixed(2)}
              </p>
            </div>
          )}
        </section>

        <aside>
          <h2 className={cn('font-semibold', tvMode ? 'text-2xl' : 'text-base')}>
            Up next
          </h2>
          {queue.filter((q) => q.status === 'queued').length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">Queue is empty.</p>
          ) : (
            <ol className="mt-3 space-y-2">
              {queue
                .filter((q) => q.status === 'queued')
                .slice(0, tvMode ? 8 : 6)
                .map((q, idx) => (
                  <li
                    key={q.id}
                    className="flex items-center gap-3 rounded-md border bg-accent/30 p-2"
                  >
                    <span className="w-6 text-right text-sm text-muted-foreground">
                      {idx + 1}
                    </span>
                    {q.song?.thumbnail_url && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={q.song.thumbnail_url}
                        alt=""
                        className={cn(
                          'rounded object-cover',
                          tvMode ? 'h-14 w-14' : 'h-10 w-10',
                        )}
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p
                        className={cn(
                          'truncate font-medium',
                          tvMode ? 'text-lg' : 'text-sm',
                        )}
                      >
                        {q.song?.title ?? 'Unknown'}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {q.song?.artist ?? ''}
                      </p>
                    </div>
                    <span className="rounded-full bg-primary/20 px-2 py-1 text-xs font-medium text-primary">
                      €{(q.current_bid_cents / 100).toFixed(2)}
                    </span>
                  </li>
                ))}
            </ol>
          )}
        </aside>
      </div>
    </main>
  );
}
