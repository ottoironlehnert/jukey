import { NextResponse, type NextRequest } from 'next/server';
import type Stripe from 'stripe';
import { stripe } from '@/lib/stripe';
import { createAdminClient } from '@/lib/supabase/admin';
import { logger } from '@/lib/log';

export const runtime = 'nodejs';
// Stripe needs the raw request body for signature verification.
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  const log = logger(request);
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    log.error('stripe_webhook.not_configured');
    return NextResponse.json({ error: 'webhook_not_configured' }, { status: 500 });
  }

  const signature = request.headers.get('stripe-signature');
  if (!signature) {
    log.warn('stripe_webhook.missing_signature');
    return NextResponse.json({ error: 'missing_signature' }, { status: 400 });
  }

  const payload = await request.text();

  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(payload, signature, secret);
  } catch (e) {
    const message = e instanceof Error ? e.message : 'invalid_signature';
    log.warn({ err: message }, 'stripe_webhook.signature_verification_failed');
    return NextResponse.json(
      { error: 'signature_verification_failed', detail: message },
      { status: 400 },
    );
  }

  log.info({ event_type: event.type, event_id: event.id }, 'stripe_webhook.received');

  const supabase = createAdminClient();

  // Idempotency check at the HTTP layer. mark_webhook_processed inserts
  // event.id into processed_webhooks; if the id already exists, the RPC
  // returns duplicate=true and we short-circuit. This guards against
  // Stripe's automatic retries (and our own retries on 5xx). Combined with
  // grant_credits' payment_intent-keyed idempotency, double-credit is
  // unreachable via any single-failure path.
  const { data: markData, error: markErr } = await supabase.rpc('mark_webhook_processed', {
    p_event_id: event.id,
    p_event_type: event.type,
    p_metadata: {
      livemode: event.livemode,
      api_version: event.api_version,
    },
  });
  if (markErr) {
    log.error({ err: markErr.message, event_id: event.id }, 'stripe_webhook.mark_failed');
    return NextResponse.json({ error: markErr.message }, { status: 500 });
  }
  const mark = markData as { ok: boolean; duplicate?: boolean };
  if (mark.duplicate) {
    log.info({ event_id: event.id }, 'stripe_webhook.duplicate');
    return NextResponse.json({ received: true, duplicate: true });
  }

  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object;
      if (session.payment_status !== 'paid') break;

      const userId = (session.metadata?.userId ?? session.client_reference_id) as
        | string
        | undefined;
      const creditsCents = Number(session.metadata?.creditsCents ?? 0);
      const paymentIntentId =
        typeof session.payment_intent === 'string'
          ? session.payment_intent
          : session.payment_intent?.id;

      if (!userId || !creditsCents || !paymentIntentId) {
        return NextResponse.json({ error: 'missing_metadata' }, { status: 400 });
      }

      const { data, error } = await supabase.rpc('grant_credits', {
        p_user_id: userId,
        p_amount_cents: creditsCents,
        p_payment_intent: paymentIntentId,
      });

      if (error) {
        log.error({ err: error.message, event_id: event.id, user_id: userId }, 'stripe_webhook.grant_credits_failed');
        // Return 500 so Stripe retries (we've already idempotency-stamped,
        // but retry uses event.id so the dedupe still holds).
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      log.info(
        { event_id: event.id, user_id: userId, credits_cents: creditsCents },
        'stripe_webhook.credits_granted',
      );
      return NextResponse.json({ received: true, result: data });
    }

    // Logged-only events for now — record in processed_webhooks (already
    // done above) and ack. Future work: surface in /admin/money.
    case 'checkout.session.expired':
    case 'payment_intent.payment_failed':
    case 'charge.refunded':
      break;

    default:
      break;
  }

  return NextResponse.json({ received: true });
}
