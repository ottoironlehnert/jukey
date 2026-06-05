'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { cn } from '@/lib/utils';

export type QueueItem = {
  id: string;
  current_bid_cents: number;
  status: string;
  queued_at: string;
  user_id: string;
  song: {
    title: string;
    artist: string;
    thumbnail_url: string | null;
    duration_seconds: number;
  } | null;
};

export function LiveQueue({
  venueId,
  initial,
  currentUserId,
}: {
  venueId: string;
  initial: QueueItem[];
  currentUserId?: string | null;
}) {
  const [queue, setQueue] = useState<QueueItem[]>(initial);

  useEffect(() => {
    const supabase = createClient();

    async function refetch() {
      const { data } = await supabase
        .from('queue')
        .select(
          `
            id,
            current_bid_cents,
            status,
            queued_at,
            user_id,
            songs:song_id ( title, artist, thumbnail_url, duration_seconds )
          `,
        )
        .eq('venue_id', venueId)
        .in('status', ['queued', 'playing'])
        .order('status', { ascending: false })
        .order('current_bid_cents', { ascending: false })
        .order('queued_at', { ascending: true });

      if (!data) return;
      setQueue(
        data.map((row) => {
          const s = row.songs as
            | QueueItem['song']
            | NonNullable<QueueItem['song']>[]
            | null;
          const song = Array.isArray(s) ? (s[0] ?? null) : (s ?? null);
          return {
            id: row.id,
            current_bid_cents: row.current_bid_cents,
            status: row.status,
            queued_at: row.queued_at,
            user_id: row.user_id,
            song,
          };
        }),
      );
    }

    const channel = supabase
      .channel(`queue:venue:${venueId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'queue',
          filter: `venue_id=eq.${venueId}`,
        },
        () => {
          void refetch();
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [venueId]);

  if (queue.length === 0) {
    return (
      <div className="mt-4 rounded-2xl border border-dashed bg-secondary/40 p-6 text-center">
        <p className="font-medium">Quiet for a sec — queue is empty.</p>
        <p className="mt-1 text-sm text-muted-foreground">
          First bid plays straight away. Tap <strong>Add a song</strong> above and pick anything.
        </p>
      </div>
    );
  }

  return (
    <ol className="mt-4 space-y-2">
      {queue.map((q, idx) => {
        const isMine = currentUserId != null && q.user_id === currentUserId;
        const isLive = q.status === 'playing';
        return (
          <li
            key={q.id}
            className={cn(
              'flex items-center gap-3 rounded-2xl border p-3 text-sm transition',
              isMine
                ? 'border-primary bg-primary/10'
                : 'border-border bg-card',
              isLive && 'ring-2 ring-primary/30',
            )}
          >
            <span
              className={cn(
                'w-6 text-right text-sm tabular-nums',
                isMine ? 'font-semibold text-primary' : 'text-muted-foreground',
              )}
            >
              {idx + 1}
            </span>
            {q.song?.thumbnail_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={q.song.thumbnail_url}
                alt=""
                className="h-11 w-11 rounded-lg object-cover"
              />
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">
                {q.song?.title ?? 'Unknown'}
                {isMine && (
                  <span className="ml-2 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary-foreground">
                    you
                  </span>
                )}
              </p>
              <p className="truncate text-xs text-muted-foreground">{q.song?.artist ?? ''}</p>
            </div>
            <span
              className={cn(
                'rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums',
                isMine ? 'bg-primary text-primary-foreground' : 'bg-primary/10 text-primary',
              )}
            >
              €{(q.current_bid_cents / 100).toFixed(2)}
            </span>
            {isLive && (
              <span className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-primary">
                <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
                live
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
