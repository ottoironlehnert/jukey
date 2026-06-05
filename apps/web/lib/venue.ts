// Server-only helpers used by the venue dashboard pages.
// We do auth checks here, then use the service-role admin client for the
// actual reads/writes — this sidesteps RLS on venue_users (which only allows
// members to read themselves) without leaking data, because every helper
// re-verifies membership for the calling user.

import 'server-only';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Database } from '@/types/database';

type Role = Database['public']['Enums']['venue_role'];

export type VenueSummary = {
  id: string;
  slug: string;
  name: string;
  city: string;
  role: Role;
};

async function getUserOrRedirect() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect('/auth/login?next=/dashboard');
  }
  return user;
}

export async function myVenues(): Promise<VenueSummary[]> {
  const user = await getUserOrRedirect();
  const admin = createAdminClient();

  const { data, error } = await admin
    .from('venue_users')
    .select('role, venues:venue_id ( id, slug, name, city )')
    .eq('user_id', user.id);
  if (error) throw new Error(error.message);

  return (data ?? [])
    .map((row) => {
      const v = row.venues as
        | { id: string; slug: string; name: string; city: string }
        | { id: string; slug: string; name: string; city: string }[]
        | null;
      const venue = Array.isArray(v) ? v[0] : v;
      if (!venue) return null;
      return { ...venue, role: row.role };
    })
    .filter((v): v is VenueSummary => v !== null);
}

/**
 * Resolve the venue the dashboard is acting on. Uses ?venueId query param if
 * present (validated for membership), otherwise the user's first venue. If the
 * user owns nothing, redirects to /dashboard/join.
 */
export async function resolveDashboardVenue(
  preferVenueId?: string,
): Promise<{ venueId: string; role: Role; venues: VenueSummary[] }> {
  const venues = await myVenues();
  if (venues.length === 0) {
    redirect('/dashboard/join');
  }
  if (preferVenueId) {
    const match = venues.find((v) => v.id === preferVenueId);
    if (match) return { venueId: match.id, role: match.role, venues };
  }
  return { venueId: venues[0].id, role: venues[0].role, venues };
}

export async function requireVenueAccess(venueId: string): Promise<{ role: Role }> {
  const user = await getUserOrRedirect();
  const admin = createAdminClient();
  const { data, error } = await admin
    .from('venue_users')
    .select('role')
    .eq('venue_id', venueId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) redirect('/dashboard/join');
  return { role: data.role };
}
