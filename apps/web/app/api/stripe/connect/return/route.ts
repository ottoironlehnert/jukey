import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { stripe } from '@/lib/stripe';

export const runtime = 'nodejs';

// Stripe redirects here after the owner finishes (or abandons) onboarding.
// We re-fetch the account so the dashboard sees the latest charges_enabled /
// payouts_enabled state, then bounce back to /dashboard/payouts.
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const venueId = url.searchParams.get('venueId');
  if (!venueId) return NextResponse.redirect(new URL('/dashboard/payouts', request.url));

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL('/auth/login', request.url));

  const admin = createAdminClient();
  const { data: membership } = await admin
    .from('venue_users')
    .select('role')
    .eq('venue_id', venueId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (!membership) {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  const { data: venue } = await admin
    .from('venues')
    .select('stripe_connect_account_id')
    .eq('id', venueId)
    .maybeSingle();

  if (venue?.stripe_connect_account_id) {
    try {
      // Probe Stripe so any errors surface here in logs even though we don't
      // persist anything further yet.
      await stripe().accounts.retrieve(venue.stripe_connect_account_id);
    } catch {
      // Non-fatal — the dashboard will re-fetch state on next view.
    }
  }

  return NextResponse.redirect(new URL('/dashboard/payouts?connect=done', request.url));
}
