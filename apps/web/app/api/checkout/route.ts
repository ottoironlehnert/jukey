import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { CREDIT_BUNDLES } from '@bidly/shared/schemas';
import { createClient } from '@/lib/supabase/server';
import { stripe } from '@/lib/stripe';

export const runtime = 'nodejs';

const BodySchema = z.object({
  priceCents: z.number().int().refine(
    (v) => CREDIT_BUNDLES.some((b) => b.priceCents === v),
    { message: 'Unknown bundle' },
  ),
  venueSlug: z.string().min(2).max(64).regex(/^[a-z0-9-]+$/).optional(),
});

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as unknown;
  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_input', issues: parsed.error.flatten() }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'not_authenticated' }, { status: 401 });
  }

  const bundle = CREDIT_BUNDLES.find((b) => b.priceCents === parsed.data.priceCents);
  if (!bundle) {
    return NextResponse.json({ error: 'unknown_bundle' }, { status: 400 });
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? new URL(request.url).origin;
  const returnPath = parsed.data.venueSlug ? `/v/${parsed.data.venueSlug}/wallet` : '/';

  try {
    const session = await stripe().checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card'],
      customer_email: user.email ?? undefined,
      client_reference_id: user.id,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: 'eur',
            unit_amount: bundle.priceCents,
            product_data: { name: bundle.label },
          },
        },
      ],
      metadata: {
        userId: user.id,
        creditsCents: String(bundle.creditsCents),
        priceCents: String(bundle.priceCents),
      },
      success_url: `${appUrl}${returnPath}?purchase=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appUrl}${returnPath}?purchase=cancelled`,
    });

    if (!session.url) {
      return NextResponse.json({ error: 'stripe_no_url' }, { status: 502 });
    }
    return NextResponse.json({ url: session.url });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'stripe_failed';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
