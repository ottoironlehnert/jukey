'use client';

import { useRouter } from 'next/navigation';
import type { Locale } from '@/lib/i18n';

export function LocaleSwitch({ current }: { current: Locale }) {
  const router = useRouter();

  function setLocale(next: Locale) {
    // 1-year cookie, lax samesite so the cookie roundtrips on the next nav.
    document.cookie = `jukey_locale=${next}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
    router.refresh();
  }

  return (
    <div className="flex items-center gap-1 text-xs">
      {(['en', 'pt-PT'] as const).map((loc) => (
        <button
          key={loc}
          type="button"
          onClick={() => setLocale(loc)}
          className={
            loc === current
              ? 'rounded-full bg-primary px-2.5 py-0.5 font-semibold text-primary-foreground'
              : 'rounded-full px-2.5 py-0.5 text-muted-foreground hover:bg-accent'
          }
        >
          {loc === 'pt-PT' ? 'PT' : 'EN'}
        </button>
      ))}
    </div>
  );
}
