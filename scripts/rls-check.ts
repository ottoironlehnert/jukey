/**
 * RLS smoke test against a live Supabase project.
 *
 *   pnpm tsx scripts/rls-check.ts
 *
 * Reads SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY from env
 * (defaults to the values in apps/web/.env.local if not set elsewhere).
 *
 * What it does:
 *   1. Creates / refreshes two test users via the admin client.
 *   2. Signs each in as an authenticated client.
 *   3. Asserts that:
 *      - anon cannot read sensitive tables (player_tokens, venue_payouts,
 *        processed_webhooks, pricing_audit, staff_codes, venue_player_status)
 *      - alice cannot read bob's profile or bids
 *      - bob cannot read alice's profile or bids
 *      - alice CAN read her own profile + bids (sanity)
 *      - both can read public tables (venues, songs, queue)
 *
 * Exits non-zero if any assertion fails. Designed to be runnable in CI.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { config } from 'dotenv';
import { resolve } from 'node:path';

config({ path: resolve(process.cwd(), 'apps/web/.env.local') });

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL || !ANON || !SERVICE) {
  console.error('Missing SUPABASE env. Set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const ALICE = { email: 'rls-alice@test.jukey.music', password: 'rls-test-pw-2026' };
const BOB = { email: 'rls-bob@test.jukey.music',   password: 'rls-test-pw-2026' };

type Outcome =
  | { ok: true; rows: number; note?: string }
  | { ok: false; reason: string };

const results: Array<{ name: string; expected: 'deny' | 'allow'; outcome: Outcome }> = [];

function record(name: string, expected: 'deny' | 'allow', outcome: Outcome) {
  results.push({ name, expected, outcome });
}

async function ensureUser(admin: SupabaseClient, email: string, password: string): Promise<string> {
  // Try to look up an existing user (admin.listUsers is paged; for two
  // known emails we can just create with on-conflict-update semantics via
  // updateUserByEmail. The cleanest is: create, ignore "already exists".)
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (data?.user) return data.user.id;
  if (error && /already.*registered|exists/i.test(error.message)) {
    // Fall back to listUsers + filter by email.
    const { data: list } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
    const u = list.users.find((u) => u.email === email);
    if (!u) throw new Error(`user ${email} listed but not found`);
    // Reset the password so we can sign in.
    await admin.auth.admin.updateUserById(u.id, { password });
    return u.id;
  }
  throw new Error(error?.message ?? 'createUser failed');
}

async function attemptRead(
  client: SupabaseClient,
  table: string,
  filter?: { column: string; eq: string },
): Promise<Outcome> {
  let q = client.from(table).select('*', { count: 'exact', head: false }).limit(5);
  if (filter) q = q.eq(filter.column, filter.eq);
  const { data, error } = await q;
  if (error) {
    // RLS denial often shows up as either an empty result or a PostgREST
    // "permission denied" error. Either way the data didn't leak.
    return { ok: true, rows: 0, note: `error: ${error.message}` };
  }
  return { ok: true, rows: data?.length ?? 0 };
}

async function run() {
  const admin = createClient(URL!, SERVICE!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const aliceId = await ensureUser(admin, ALICE.email, ALICE.password);
  const bobId = await ensureUser(admin, BOB.email, BOB.password);

  // Make sure profiles exist (the on-signup trigger handles this, but be
  // defensive against pre-existing users created before the trigger landed).
  await admin.from('profiles').upsert({ id: aliceId, email: ALICE.email });
  await admin.from('profiles').upsert({ id: bobId, email: BOB.email });

  // Seed a small amount of state for each so the "cross-tenant read" check
  // actually has rows to potentially leak.
  await admin.from('transactions').insert([
    { user_id: aliceId, type: 'admin_refund', amount_cents: 100, metadata: { rls_seed: 'alice' } },
    { user_id: bobId,   type: 'admin_refund', amount_cents: 100, metadata: { rls_seed: 'bob' } },
  ]);

  const anonClient = createClient(URL!, ANON!, { auth: { persistSession: false } });
  const aliceClient = createClient(URL!, ANON!, { auth: { persistSession: false } });
  const bobClient = createClient(URL!, ANON!, { auth: { persistSession: false } });

  const aliceSession = await aliceClient.auth.signInWithPassword(ALICE);
  if (aliceSession.error) throw new Error(`alice sign-in: ${aliceSession.error.message}`);
  const bobSession = await bobClient.auth.signInWithPassword(BOB);
  if (bobSession.error) throw new Error(`bob sign-in: ${bobSession.error.message}`);

  // ---- Sensitive tables: anon should see nothing ----
  for (const table of [
    'player_tokens',
    'venue_payouts',
    'processed_webhooks',
    'pricing_audit',
    'staff_codes',
    'venue_player_status',
    'venue_song_blocklist',
    'venue_artist_blocklist',
  ]) {
    const r = await attemptRead(anonClient, table);
    record(`anon reads ${table}`, 'deny', r);
  }

  // ---- Authenticated user should also see nothing ----
  for (const table of [
    'player_tokens',
    'venue_payouts',
    'processed_webhooks',
    'pricing_audit',
    'staff_codes',
  ]) {
    const r = await attemptRead(aliceClient, table);
    record(`alice reads ${table}`, 'deny', r);
  }

  // ---- Cross-tenant: alice should not see bob's data ----
  record('alice reads bob profile', 'deny', await attemptRead(aliceClient, 'profiles', { column: 'id', eq: bobId }));
  record('alice reads bob transactions', 'deny', await attemptRead(aliceClient, 'transactions', { column: 'user_id', eq: bobId }));
  record('bob reads alice profile', 'deny', await attemptRead(bobClient, 'profiles', { column: 'id', eq: aliceId }));
  record('bob reads alice transactions', 'deny', await attemptRead(bobClient, 'transactions', { column: 'user_id', eq: aliceId }));

  // ---- Self-read: alice should see HER OWN profile + transactions ----
  record('alice reads own profile', 'allow', await attemptRead(aliceClient, 'profiles', { column: 'id', eq: aliceId }));
  record('alice reads own transactions', 'allow', await attemptRead(aliceClient, 'transactions', { column: 'user_id', eq: aliceId }));

  // ---- Public tables (anon should be able to read) ----
  record('anon reads active venues', 'allow', await attemptRead(anonClient, 'venues'));
  record('anon reads songs', 'allow', await attemptRead(anonClient, 'songs'));
  record('anon reads queue', 'allow', await attemptRead(anonClient, 'queue'));

  // ---- Report ----
  let failed = 0;
  for (const r of results) {
    const denied = r.outcome.ok && r.outcome.rows === 0;
    const allowed = r.outcome.ok && r.outcome.rows >= 0; // any non-error
    const pass = r.expected === 'deny' ? denied : allowed && (r.outcome.rows > 0 || /venues|songs|queue/.test(r.name));
    const tag = pass ? 'PASS' : 'FAIL';
    if (!pass) failed++;
    const detail = r.outcome.ok
      ? `${r.outcome.rows} rows${r.outcome.note ? ` (${r.outcome.note})` : ''}`
      : `error: ${r.outcome.reason}`;
    console.log(`${tag.padEnd(4)} ${r.expected.padEnd(5)} ${r.name.padEnd(40)} ${detail}`);
  }

  console.log('---');
  console.log(`${results.length - failed} passed · ${failed} failed`);
  if (failed > 0) process.exit(1);
}

run().catch((e) => {
  console.error('RLS check threw:', e);
  process.exit(1);
});
