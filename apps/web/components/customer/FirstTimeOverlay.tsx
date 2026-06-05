'use client';

import { useEffect, useState } from 'react';
import { tr, type Locale } from '@/lib/i18n';

const KEY = 'jukey:onboarded:v1';

/**
 * Shown on the customer's first visit to any venue. localStorage-dismissed
 * permanently after the first dismiss. Keeps copy to three sentences max.
 */
export function FirstTimeOverlay({
  venueName,
  locale = 'en',
}: {
  venueName: string;
  locale?: Locale;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      if (!window.localStorage.getItem(KEY)) setOpen(true);
    } catch {
      /* ignore */
    }
  }, []);

  function close() {
    try {
      window.localStorage.setItem(KEY, new Date().toISOString());
    } catch {
      /* ignore */
    }
    setOpen(false);
  }

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="first-time-title"
      className="fixed inset-0 z-40 flex items-end justify-center bg-foreground/40 backdrop-blur-sm sm:items-center"
      onClick={close}
    >
      <div
        className="w-full max-w-md rounded-t-3xl bg-card p-6 shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="text-xs font-medium uppercase tracking-widest text-primary">
          {tr(locale, 'onboard.welcome_prefix')} {venueName}
        </p>
        <h2 id="first-time-title" className="mt-2 text-2xl font-bold tracking-tight">
          {tr(locale, 'onboard.title')}
        </h2>
        <ol className="mt-4 space-y-3 text-sm">
          {[
            tr(locale, 'onboard.step1'),
            tr(locale, 'onboard.step2'),
            tr(locale, 'onboard.step3'),
          ].map((step, i) => (
            <li key={i} className="flex gap-3">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 font-semibold text-primary">
                {i + 1}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
        <button
          type="button"
          onClick={close}
          className="mt-6 w-full rounded-full bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground shadow-sm transition hover:scale-[1.01]"
        >
          {tr(locale, 'onboard.cta')}
        </button>
      </div>
    </div>
  );
}
