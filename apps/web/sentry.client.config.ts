import * as Sentry from '@sentry/nextjs';
import { scrubEvent } from '@/lib/sentry-scrub';

if (process.env.NEXT_PUBLIC_SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    tracesSampleRate: 0.1,
    replaysOnErrorSampleRate: 1.0,
    replaysSessionSampleRate: 0,
    debug: false,
    beforeSend: scrubEvent,
    beforeBreadcrumb(breadcrumb) {
      // Drop breadcrumbs that capture form input / URL keystrokes.
      if (breadcrumb.category === 'ui.input') return null;
      return breadcrumb;
    },
  });
}
