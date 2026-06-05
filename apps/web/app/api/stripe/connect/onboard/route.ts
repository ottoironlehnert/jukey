import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { stripe } from '@/lib/stripe';

export const runtime = 'nodejs';

const BodySchema = z.object({
  venueId: z.string().uuid(),
});

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as unknown;
  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_input' }, { status: 400 });
  }
  const { venueId } = parsed.data;

  // Caller must be a member of the venue.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'not_authenticated' }, { status: 401 });

  const admin = createAdminClient();
  const { data: membership } = await admin
    .from('venue_users')
    .select('role')
    .eq('venue_id', venueId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (!membership) return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  const { data: venue } = await admin
    .from('venues')
    .select('id, name, country, stripe_connect_account_id')
    .eq('id', venueId)
    .maybeSingle();
  if (!venue) return NextResponse.json({ error: 'venue_not_found' }, { status: 404 });

  const s = stripe();
  let accountId = venue.stripe_connect_account_id;

  try {
    if (!accountId) {
      const account = await s.accounts.create({
        type: 'express',
        country: venue.country || 'PT',
        email: user.email ?? undefined,
        business_profile: { name: venue.name },
        capabilities: {
          card_payments: { requested: true },
          transfers: { requested: true },
        },
      });
      accountId = account.id;
      await admin
        .from('venues')
        .update({ stripe_connect_account_id: accountId })
        .eq('id', venueId);
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? new URL(request.url).origin;
    const link = await s.accountLinks.create({
      account: accountId,
      refresh_url: `${appUrl}/dashboard/payouts?connect=refresh`,
      return_url: `${appUrl}/api/stripe/connect/return?venueId=${venueId}`,
      type: 'account_onboarding',
    });

    return NextResponse.json({ url: link.url });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'stripe_failed';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
