// Sentry beforeSend / beforeSendTransaction PII scrubber.
// Walks the event tree and redacts:
//   - email addresses
//   - phone numbers (international formats)
//   - Stripe identifiers (pi_, tr_, ch_, cus_, sub_, whsec_, sk_, rk_)
// Applied at the SDK boundary so PII never leaves the process. Conservative
// regex set — false positives are preferable to leaks.

// We deliberately accept the narrower ErrorEvent shape that Sentry's
// beforeSend callback receives. The function still works for any Event-like
// object (used by the unit tests), but the explicit ErrorEvent type lets
// `beforeSend: scrubEvent` satisfy Sentry's typed callback signature.
import type { ErrorEvent, EventHint } from '@sentry/nextjs';

type Event = ErrorEvent;

const EMAIL = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
// URL-encoded form (e.g. `?q=otto%40nanomasters.ai`).
const EMAIL_ENCODED = /\b[A-Za-z0-9._%+-]+%40[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
// International phone — leading + optional, 7+ digits, allows separators.
const PHONE = /\+?\d[\d\s().-]{7,}\d/g;
// Stripe-prefixed identifiers. The body allows underscores so we catch the
// `sk_test_<rand>` / `whsec_<rand>` shapes alongside `pi_<rand>`.
const STRIPE = /\b(?:pi|tr|ch|cus|sub|seti|whsec|sk|rk|acct|fil)_[A-Za-z0-9_]{8,}/g;

function scrubString(s: string): string {
  return s
    .replace(EMAIL, '[REDACTED:email]')
    .replace(EMAIL_ENCODED, '[REDACTED:email]')
    .replace(PHONE, '[REDACTED:phone]')
    .replace(STRIPE, '[REDACTED:stripe]');
}

const PII_KEY_PATTERN = /email|phone|stripe_payment_intent_id|stripe_transfer_id|customer/i;

function scrubValue(v: unknown, depth = 0): unknown {
  if (depth > 8) return v;
  if (typeof v === 'string') return scrubString(v);
  if (Array.isArray(v)) return v.map((x) => scrubValue(x, depth + 1));
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v)) {
      if (PII_KEY_PATTERN.test(k) && typeof val === 'string') {
        out[k] = '[REDACTED]';
      } else {
        out[k] = scrubValue(val, depth + 1);
      }
    }
    return out;
  }
  return v;
}

export function scrubEvent(event: Event, _hint: EventHint): Event | null {
  // Headline message + exception messages.
  if (event.message) event.message = scrubString(event.message);
  if (event.exception?.values) {
    for (const ex of event.exception.values) {
      if (ex.value) ex.value = scrubString(ex.value);
    }
  }
  // Breadcrumbs (often contain URLs / form data).
  if (event.breadcrumbs) {
    event.breadcrumbs = event.breadcrumbs.map((b) => ({
      ...b,
      message: typeof b.message === 'string' ? scrubString(b.message) : b.message,
      data: (scrubValue(b.data) as typeof b.data) ?? b.data,
    }));
  }
  // Request payload + headers — Next captures these for server errors.
  if (event.request) {
    if (typeof event.request.url === 'string') {
      event.request.url = scrubString(event.request.url);
    }
    if (event.request.data) {
      event.request.data = scrubValue(event.request.data);
    }
    if (event.request.headers) {
      event.request.headers = scrubValue(event.request.headers) as typeof event.request.headers;
    }
    if (event.request.query_string && typeof event.request.query_string === 'string') {
      event.request.query_string = scrubString(event.request.query_string);
    }
  }
  // User context — keep id (it's just a UUID, no direct PII) but strip the
  // email/username Sentry attaches by default.
  if (event.user) {
    event.user = { id: event.user.id };
  }
  // Extras + contexts (top-level kvp blobs).
  if (event.extra) event.extra = scrubValue(event.extra) as typeof event.extra;
  if (event.contexts) event.contexts = scrubValue(event.contexts) as typeof event.contexts;
  return event;
}
