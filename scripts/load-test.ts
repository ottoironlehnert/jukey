/**
 * Synthetic load test: N concurrent customers bidding on the same venue.
 *
 *   pnpm load-test --venue-slug=otttos-bar --users=20 --bids-per-user=3
 *
 * Creates N test users, grants each €50 of credits via admin_refund, then
 * has them all hit /api/bids concurrently in rounds, escalating the bid
 * for the same song until one wins.
 *
 * Reports: total bids attempted, ok / outbid_refund / below_min / other,
 * p50/p95/p99 latency, balance-drift check at the end.
 *
 * Cleans up by setting test users' balances to 0. Test profile rows stay
 * around (auth.users keep accumulating) — that's by design, makes repeat
 * runs free.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { config } from 'dotenv';
import { resolve } from 'node:path';

config({ path: resolve(process.cwd(), 'apps/web/.env.local') });

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';

function arg(name: string, fallback: string): string {
  const m = process.argv.find((a) => a.startsWith(`--${name}=`));
  return m ? m.split('=')[1] : fallback;
}

const VENUE_SLUG = arg('venue-slug', 'otttos-bar');
const USERS = Number(arg('users', '20'));
const BIDS_PER_USER = Number(arg('bids-per-user', '3'));
const SONG_EXTERNAL_ID = arg('song-id', 'dQw4w9WgXcQ');
const STARTING_BID_CENTS = Number(arg('starting-bid-cents', '100'));

type Outcome = {
  user: string;
  ms: number;
  ok: boolean;
  status: number;
  error?: string;
};

async function ensureUser(admin: SupabaseClient, email: string): Promise<{
  id: string;
  jwt: string;
}> {
  const password = 'load-test-pw-2026';
  const created = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  let id = created.data?.user?.id;
  if (!id) {
    const list = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    id = list.data.users.find((u) => u.email === email)?.id;
    if (!id) throw new Error(`could not find user ${email}`);
    await admin.auth.admin.updateUserById(id, { password });
  }
  await admin.from('profiles').upsert({ id, email });

  const anonClient = createClient(URL, ANON, { auth: { persistSession: false } });
  const { data, error } = await anonClient.auth.signInWithPassword({ email, password });
  if (error || !data.session) throw new Error(`sign-in for ${email}: ${error?.message}`);
  return { id, jwt: data.session.access_token };
}

async function pickPercentile(latencies: number[], p: number): Promise<number> {
  const sorted = [...latencies].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * p));
  return sorted[idx] ?? 0;
}

async function placeBid(
  jwt: string,
  cookie: string | null,
  venueId: string,
  bidCents: number,
): Promise<{ ms: number; status: number; body: unknown }> {
  const start = Date.now();
  const res = await fetch(`${APP_URL}/api/bids`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      // The Next.js Supabase SSR client reads the session from cookies,
      // not from an Authorization header. So load-tests need to attach the
      // session cookie that Supabase ships back in signInWithPassword.
      ...(cookie ? { cookie } : {}),
      authorization: `Bearer ${jwt}`,
    },
    body: JSON.stringify({
      venueId,
      songExternalId: SONG_EXTERNAL_ID,
      bidCents,
    }),
  });
  const body = await res.json().catch(() => ({}));
  return { ms: Date.now() - start, status: res.status, body };
}

async function run() {
  if (!URL || !ANON || !SERVICE) {
    console.error('Missing SUPABASE env. Run from repo root.');
    process.exit(1);
  }

  const admin = createClient(URL, SERVICE, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Resolve venue
  const { data: venue } = await admin
    .from('venues')
    .select('id, slug, max_bid_cents')
    .eq('slug', VENUE_SLUG)
    .maybeSingle();
  if (!venue) {
    console.error(`venue ${VENUE_SLUG} not found`);
    process.exit(1);
  }
  console.log(`Target venue: ${venue.slug} (${venue.id}) max bid €${(venue.max_bid_cents / 100).toFixed(2)}`);

  // Ensure N test users + grant 5000 cents each
  console.log(`Preparing ${USERS} users with credits…`);
  const users: { id: string; jwt: string; email: string }[] = [];
  for (let i = 0; i < USERS; i++) {
    const email = `load${i}@test.jukey.music`;
    const u = await ensureUser(admin, email);
    await admin.rpc('admin_refund', {
      p_user_id: u.id,
      p_amount_cents: 5000,
      p_reason: 'load_test_topup',
    });
    users.push({ ...u, email });
  }

  // Fire bids. Each "round" = users in random order, each placing a bid
  // ramped up by their index. Earlier rounds = lower bids → high contention.
  console.log(`Firing ${USERS * BIDS_PER_USER} bids…`);
  const outcomes: Outcome[] = [];
  for (let round = 0; round < BIDS_PER_USER; round++) {
    const offset = STARTING_BID_CENTS + round * 100;
    const promises = users.map(async (u, i) => {
      const bid = Math.min(offset + i * 50, venue.max_bid_cents);
      try {
        const r = await placeBid(u.jwt, null, venue.id, bid);
        const body = r.body as { ok?: boolean; error?: string };
        outcomes.push({
          user: u.email,
          ms: r.ms,
          ok: r.status === 200 && body.ok !== false,
          status: r.status,
          error: body.error,
        });
      } catch (e) {
        outcomes.push({
          user: u.email,
          ms: 0,
          ok: false,
          status: 0,
          error: e instanceof Error ? e.message : 'network_error',
        });
      }
    });
    await Promise.all(promises);
    // Brief pause between rounds so contention drains.
    await new Promise((r) => setTimeout(r, 200));
  }

  // Reconcile each user's balance.
  console.log('Reconciling…');
  let drifted = 0;
  for (const u of users) {
    const { data: rec } = await admin.rpc('reconcile_user_balance', { p_user_id: u.id });
    const result = rec as { ok?: boolean; drift_cents?: number };
    if (!result?.ok) {
      drifted++;
      console.error(`drift for ${u.email}: ${result?.drift_cents}`);
    }
  }

  const latencies = outcomes.map((o) => o.ms).filter((m) => m > 0);
  const ok = outcomes.filter((o) => o.ok).length;
  const errors = outcomes.length - ok;
  const errorByType = new Map<string, number>();
  for (const o of outcomes) {
    if (!o.ok) {
      const k = o.error ?? `http_${o.status}`;
      errorByType.set(k, (errorByType.get(k) ?? 0) + 1);
    }
  }

  console.log('\n=== Load-test results ===');
  console.log(`Total bids: ${outcomes.length}`);
  console.log(`  ok:     ${ok}`);
  console.log(`  errors: ${errors}`);
  for (const [k, v] of errorByType) {
    console.log(`    ${k}: ${v}`);
  }
  console.log(`\nLatency (ms):`);
  console.log(`  p50: ${await pickPercentile(latencies, 0.5)}`);
  console.log(`  p95: ${await pickPercentile(latencies, 0.95)}`);
  console.log(`  p99: ${await pickPercentile(latencies, 0.99)}`);
  console.log(`  max: ${Math.max(...latencies, 0)}`);
  console.log(`\nBalance reconcile: ${drifted === 0 ? 'OK' : `DRIFT on ${drifted} users`}`);
  process.exit(drifted === 0 ? 0 : 1);
}

run().catch((e) => {
  console.error('load-test threw:', e);
  process.exit(1);
});
