// Server-only locale resolution. Importing this from a client component
// errors at build time — `next/headers` is server-runtime only.

import 'server-only';
import { headers } from 'next/headers';
import { DEFAULT_LOCALE, type Locale } from '@/lib/i18n';

/**
 * Server-side locale resolution. Cookie override (`jukey_locale`) wins;
 * accept-language as fallback. Anything that looks like PT routes to
 * `pt-PT`; everything else gets `en`.
 */
export async function getLocale(): Promise<Locale> {
  const h = await headers();
  const cookie = h.get('cookie') ?? '';
  const m = /(?:^|;\s*)jukey_locale=([a-zA-Z-]+)/.exec(cookie);
  if (m) {
    const v = m[1];
    if (v === 'pt' || v.startsWith('pt-')) return 'pt-PT';
    if (v === 'en' || v.startsWith('en-')) return 'en';
  }
  const accept = h.get('accept-language') ?? '';
  if (/(^|,\s*)pt(-|,|$|;)/i.test(accept)) return 'pt-PT';
  return DEFAULT_LOCALE;
}
