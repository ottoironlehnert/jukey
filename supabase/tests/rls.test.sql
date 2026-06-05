-- RLS smoke tests for the policies in 0001_init.sql.
-- Run with:  supabase test db
-- Uses pgTAP (installed by Supabase by default).

begin;

-- Load pgTAP and declare how many tests we'll run.
create extension if not exists pgtap with schema extensions;
select plan(11);

-- ============== FIXTURES ==============
-- Two users + one venue + a queue row. We bypass RLS here using the
-- service-role identity that runs the migration/test script.

-- Insert directly into auth.users (Supabase test helper accepts this).
insert into auth.users (id, email)
values
  ('00000000-0000-0000-0000-000000000001', 'alice@test.local'),
  ('00000000-0000-0000-0000-000000000002', 'bob@test.local');

insert into public.profiles (id, email, display_name)
values
  ('00000000-0000-0000-0000-000000000001', 'alice@test.local', 'Alice'),
  ('00000000-0000-0000-0000-000000000002', 'bob@test.local',   'Bob');

insert into public.venues (id, slug, name)
values
  ('10000000-0000-0000-0000-000000000001', 'guilty-test', 'Guilty Test Bar');

insert into public.songs (id, external_id, source, title, artist, duration_seconds)
values
  ('20000000-0000-0000-0000-000000000001', 'yt-test-1', 'youtube', 'Test Song', 'Test Artist', 180);

insert into public.queue (id, venue_id, song_id, user_id, current_bid_cents, original_bid_cents)
values
  ('30000000-0000-0000-0000-000000000001',
   '10000000-0000-0000-0000-000000000001',
   '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-000000000001',
   200, 200);

insert into public.transactions (id, user_id, type, amount_cents)
values
  ('40000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-000000000001',
   'credit_purchase',
   600);

-- Helper: switch into the authenticated role with a given user.sub claim.
create or replace function _login_as(user_id uuid) returns void
language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', user_id::text, 'role', 'authenticated')::text,
    true
  );
end;
$$;

-- ============== PROFILES ==============
select _login_as('00000000-0000-0000-0000-000000000001');

select results_eq(
  $$ select id from public.profiles $$,
  $$ values ('00000000-0000-0000-0000-000000000001'::uuid) $$,
  'profiles: alice sees only her own profile'
);

select _login_as('00000000-0000-0000-0000-000000000002');
select is(
  (select count(*)::int from public.profiles where id = '00000000-0000-0000-0000-000000000001'),
  0,
  'profiles: bob cannot see alice''s profile'
);

-- ============== VENUES ==============
select _login_as('00000000-0000-0000-0000-000000000001');
select is(
  (select count(*)::int from public.venues where slug = 'guilty-test'),
  1,
  'venues: active venues are publicly readable by authenticated users'
);

-- Soft-deactivate then re-check
reset role;
update public.venues set is_active = false where slug = 'guilty-test';

select _login_as('00000000-0000-0000-0000-000000000001');
select is(
  (select count(*)::int from public.venues where slug = 'guilty-test'),
  0,
  'venues: inactive venues are hidden'
);

reset role;
update public.venues set is_active = true where slug = 'guilty-test';

-- ============== QUEUE ==============
select _login_as('00000000-0000-0000-0000-000000000002');
select is(
  (select count(*)::int from public.queue),
  1,
  'queue: bob (not the bidder) can read the queue'
);

select lives_ok(
  $$ insert into public.queue (venue_id, song_id, user_id, current_bid_cents, original_bid_cents)
     values ('10000000-0000-0000-0000-000000000001',
             '20000000-0000-0000-0000-000000000001',
             '00000000-0000-0000-0000-000000000002',
             250, 250) $$,
  'queue: authenticated user can insert a row with their own user_id'
);

select throws_ok(
  $$ insert into public.queue (venue_id, song_id, user_id, current_bid_cents, original_bid_cents)
     values ('10000000-0000-0000-0000-000000000001',
             '20000000-0000-0000-0000-000000000001',
             '00000000-0000-0000-0000-000000000001',
             300, 300) $$,
  '42501',
  null,
  'queue: cannot insert a row claiming another user_id'
);

-- ============== TRANSACTIONS ==============
select _login_as('00000000-0000-0000-0000-000000000001');
select is(
  (select count(*)::int from public.transactions),
  1,
  'transactions: alice sees her own transaction'
);

select _login_as('00000000-0000-0000-0000-000000000002');
select is(
  (select count(*)::int from public.transactions),
  0,
  'transactions: bob sees no transactions of his own'
);

-- ============== ANONYMOUS ==============
reset role;
select set_config('role', 'anon', true);
select set_config('request.jwt.claims', '{"role":"anon"}', true);

select is(
  (select count(*)::int from public.venues where slug = 'guilty-test'),
  1,
  'venues: anonymous users can also read active venues'
);

select is(
  (select count(*)::int from public.profiles),
  0,
  'profiles: anonymous users see no profiles'
);

select * from finish();
rollback;
