// Server-only Stripe client. Never imported from client components.

import 'server-only';
import Stripe from 'stripe';

let _stripe: Stripe | null = null;

export function stripe(): Stripe {
  if (_stripe) return _stripe;
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error('STRIPE_SECRET_KEY not configured');
  _stripe = new Stripe(key, {
    // Pin the API version so SDK upgrades don't silently change behaviour.
    apiVersion: '2025-02-24.acacia',
    typescript: true,
    appInfo: { name: 'jukey', version: '0.0.1' },
  });
  return _stripe;
}

export const STRIPE_API_VERSION = '2025-02-24.acacia' as const;
