import { describe, expect, it } from 'vitest';
import { scrubEvent } from './sentry-scrub';
import type { ErrorEvent as Event, EventHint } from '@sentry/nextjs';

const hint: EventHint = {};

describe('scrubEvent', () => {
  it('redacts emails in message and exception value', () => {
    const ev: Event = { type: undefined,
      message: 'Failed to send to otto@nanomasters.ai',
      exception: { values: [{ type: 'Error', value: 'auth failure for foo+test@bar.io' }] },
    };
    const out = scrubEvent(ev, hint);
    expect(out?.message).not.toContain('@');
    expect(out?.exception?.values?.[0]?.value).not.toContain('@');
    expect(out?.message).toContain('[REDACTED:email]');
  });

  it('redacts Stripe identifiers', () => {
    const ev: Event = { type: undefined,
      message: 'webhook for pi_3OabcDEF12345678 with sk_test_AAAABBBBCCCC failed',
    };
    const out = scrubEvent(ev, hint);
    expect(out?.message).not.toMatch(/pi_|sk_/);
  });

  it('redacts phone-like numbers', () => {
    const ev: Event = { type: undefined, message: 'SMS to +351 912 345 678 bounced' };
    const out = scrubEvent(ev, hint);
    expect(out?.message).not.toContain('912');
    expect(out?.message).toContain('[REDACTED:phone]');
  });

  it('drops user.email and user.username from the user context', () => {
    const ev: Event = { type: undefined,
      user: {
        id: '7f8b...',
        email: 'leak@example.com',
        username: 'leak',
        ip_address: '1.2.3.4',
      },
    };
    const out = scrubEvent(ev, hint);
    expect(out?.user).toEqual({ id: '7f8b...' });
  });

  it('redacts payload keys whose name implies PII regardless of value shape', () => {
    const ev: Event = { type: undefined,
      extra: {
        nested: { stripe_payment_intent_id: 'pi_3Oabc', email: 'hidden@x.com', other: 'fine' },
      },
    };
    const out = scrubEvent(ev, hint);
    const nested = (out?.extra as { nested: Record<string, unknown> } | undefined)?.nested;
    expect(nested?.stripe_payment_intent_id).toBe('[REDACTED]');
    expect(nested?.email).toBe('[REDACTED]');
    expect(nested?.other).toBe('fine');
  });

  it('scrubs the request URL', () => {
    const ev: Event = { type: undefined,
      request: { url: 'https://jukey.music/admin/users?q=otto%40nanomasters.ai' },
    };
    const out = scrubEvent(ev, hint);
    expect(out?.request?.url).toContain('[REDACTED:email]');
  });
});
