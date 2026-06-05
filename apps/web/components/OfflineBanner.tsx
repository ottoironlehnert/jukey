'use client';

import { useEffect, useState } from 'react';

/**
 * Persistent "you're offline" banner. Anchored at the top of the viewport
 * so customers mid-bid know why their action stalled. The browser fires
 * `offline` and `online` events on navigator state changes — we mirror
 * that as a reactive flag.
 */
export function OfflineBanner() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    if (typeof navigator === 'undefined') return;
    setOffline(!navigator.onLine);
    const on = () => setOffline(false);
    const off = () => setOffline(true);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  if (!offline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-0 top-0 z-50 bg-amber-500 px-4 py-2 text-center text-sm font-medium text-amber-950 shadow"
    >
      You&apos;re offline — waiting for the connection to come back.
    </div>
  );
}
