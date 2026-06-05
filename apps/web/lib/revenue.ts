// Revenue queries for the venue dashboard. All sums use the transactions
// table, treating `bid_spend` (negative) and `outbid_refund` (positive) as the
// two events that move the venue's GMV. Net = -sum(bid_spend) - sum(outbid_refund).

import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';

export type DailyRevenue = { date: string; gross_cents: number };

export type RevenueSummary = {
  todayCents: number;
  weekCents: number;
  monthCents: number;
  daily: DailyRevenue[];
};

function dayKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export async function revenueSummary(venueId: string, days = 14): Promise<RevenueSummary> {
  const admin = createAdminClient();

  // Bound the lookback to the longer of "this month so far" and `days`.
  const now = new Date();
  const startOfDay = new Date(now);
  startOfDay.setUTCHours(0, 0, 0, 0);

  const startOfWeek = new Date(startOfDay);
  startOfWeek.setUTCDate(startOfWeek.getUTCDate() - 6); // last 7 days incl today

  const startOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

  const chartStart = new Date(startOfDay);
  chartStart.setUTCDate(chartStart.getUTCDate() - (days - 1));

  const earliest = chartStart < startOfMonth ? chartStart : startOfMonth;

  const { data, error } = await admin
    .from('transactions')
    .select('type, amount_cents, created_at')
    .eq('venue_id', venueId)
    .in('type', ['bid_spend', 'outbid_refund'])
    .gte('created_at', earliest.toISOString());
  if (error) throw new Error(error.message);

  const rows = data ?? [];

  let todayCents = 0;
  let weekCents = 0;
  let monthCents = 0;
  const daily = new Map<string, number>();

  // Seed the chart range with zeros so the bar chart shows empty days.
  for (let i = 0; i < days; i++) {
    const d = new Date(chartStart);
    d.setUTCDate(d.getUTCDate() + i);
    daily.set(dayKey(d), 0);
  }

  for (const t of rows) {
    // Both transaction types use the user-facing sign convention:
    //   bid_spend: amount_cents is negative (debit from user) — gross += |amount|
    //   outbid_refund: amount_cents is positive (credit to user) — gross -= amount
    // Either way, gross += -amount_cents.
    const gross = -t.amount_cents;

    const ts = new Date(t.created_at);
    if (ts >= startOfDay) todayCents += gross;
    if (ts >= startOfWeek) weekCents += gross;
    if (ts >= startOfMonth) monthCents += gross;

    if (ts >= chartStart) {
      const k = dayKey(ts);
      daily.set(k, (daily.get(k) ?? 0) + gross);
    }
  }

  const dailyArr: DailyRevenue[] = [...daily.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([date, gross_cents]) => ({ date, gross_cents }));

  return { todayCents, weekCents, monthCents, daily: dailyArr };
}
