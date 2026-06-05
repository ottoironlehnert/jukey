-- Mirror of packages/db/migrations/0001_init.sql.
-- This duplicate exists because the Supabase CLI requires migrations under
-- `supabase/migrations/` with a timestamped filename. The canonical source is
-- packages/db/migrations/0001_init.sql — edit both, or run `pnpm db:sync`.

-- ============== EXTENSIONS ==============
create extension if not exists "uuid-ossp";
create extension if not exists "pgcrypto";

-- ============== USERS ==============
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  email text unique not null,
  credit_balance_cents integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============== VENUES ==============
create table public.venues (
  id uuid primary key default uuid_generate_v4(),
  slug text unique not null,
  name text not null,
  address text,
  city text not null default 'Lisbon',
  country text not null default 'PT',
  timezone text not null default 'Europe/Lisbon',
  base_price_cents integer not null default 150,
  max_bid_cents integer not null default 5000,
  learned_multiplier numeric(4,2) not null default 1.0,
  rev_share_venue numeric(4,3) not null default 0.500,
  rev_share_bartender numeric(4,3) not null default 0.050,
  stripe_connect_account_id text,
  is_active boolean not null default true,
  is_pilot boolean not null default true,
  pilot_ends_at timestamptz,
  opening_hours jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_venues_slug on public.venues(slug);
create index idx_venues_city on public.venues(city);

-- ============== VENUE OWNERSHIP / STAFF ==============
create type public.venue_role as enum ('owner', 'manager', 'staff');

create table public.venue_users (
  venue_id uuid not null references public.venues(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role venue_role not null default 'owner',
  created_at timestamptz not null default now(),
  primary key (venue_id, user_id)
);

-- ============== STAFF KICKBACK CODES ==============
create table public.staff_codes (
  id uuid primary key default uuid_generate_v4(),
  venue_id uuid not null references public.venues(id) on delete cascade,
  code text not null,
  staff_name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (venue_id, code)
);

-- ============== SONGS ==============
create table public.songs (
  id uuid primary key default uuid_generate_v4(),
  external_id text unique not null,
  source text not null default 'youtube',
  title text not null,
  artist text not null,
  duration_seconds integer not null,
  thumbnail_url text,
  banned_globally boolean not null default false,
  metadata jsonb,
  created_at timestamptz not null default now()
);

create index idx_songs_external_id on public.songs(external_id);

-- ============== PER-VENUE BLOCKLIST ==============
create table public.venue_song_blocklist (
  venue_id uuid not null references public.venues(id) on delete cascade,
  song_id uuid not null references public.songs(id) on delete cascade,
  reason text,
  blocked_by uuid references public.profiles(id),
  blocked_at timestamptz not null default now(),
  primary key (venue_id, song_id)
);

create table public.venue_artist_blocklist (
  venue_id uuid not null references public.venues(id) on delete cascade,
  artist text not null,
  blocked_at timestamptz not null default now(),
  primary key (venue_id, artist)
);

-- ============== QUEUE ==============
create type public.queue_status as enum (
  'queued', 'playing', 'played', 'skipped', 'cancelled', 'refunded'
);

create table public.queue (
  id uuid primary key default uuid_generate_v4(),
  venue_id uuid not null references public.venues(id) on delete cascade,
  song_id uuid not null references public.songs(id),
  user_id uuid not null references public.profiles(id),
  staff_code_id uuid references public.staff_codes(id),
  current_bid_cents integer not null,
  original_bid_cents integer not null,
  status queue_status not null default 'queued',
  queued_at timestamptz not null default now(),
  started_playing_at timestamptz,
  finished_at timestamptz
);

create index idx_queue_venue_status on public.queue(venue_id, status);
create index idx_queue_venue_bid on public.queue(venue_id, status, current_bid_cents desc, queued_at asc);

-- ============== BIDS ==============
create table public.bids (
  id uuid primary key default uuid_generate_v4(),
  queue_id uuid not null references public.queue(id) on delete cascade,
  user_id uuid not null references public.profiles(id),
  amount_cents integer not null,
  is_outbid boolean not null default false,
  created_at timestamptz not null default now()
);

create index idx_bids_queue on public.bids(queue_id);

-- ============== TRANSACTIONS ==============
create type public.transaction_type as enum (
  'credit_purchase', 'bid_spend', 'outbid_refund',
  'admin_refund', 'venue_payout', 'staff_kickback'
);

create table public.transactions (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references public.profiles(id),
  venue_id uuid references public.venues(id),
  queue_id uuid references public.queue(id),
  type transaction_type not null,
  amount_cents integer not null,
  stripe_payment_intent_id text,
  stripe_transfer_id text,
  metadata jsonb,
  created_at timestamptz not null default now()
);

create index idx_transactions_user on public.transactions(user_id, created_at desc);
create index idx_transactions_venue on public.transactions(venue_id, created_at desc);

-- ============== VENUE PAYOUTS ==============
create type public.payout_status as enum ('pending', 'processing', 'paid', 'failed');

create table public.venue_payouts (
  id uuid primary key default uuid_generate_v4(),
  venue_id uuid not null references public.venues(id),
  period_start timestamptz not null,
  period_end timestamptz not null,
  gross_cents integer not null,
  fees_cents integer not null,
  licensing_cents integer not null,
  venue_share_cents integer not null,
  staff_kickback_cents integer not null,
  platform_share_cents integer not null,
  stripe_transfer_id text,
  status payout_status not null default 'pending',
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

-- ============== PRICING AUDIT ==============
create table public.pricing_audit (
  id uuid primary key default uuid_generate_v4(),
  venue_id uuid not null references public.venues(id),
  computed_at timestamptz not null default now(),
  base_cents integer not null,
  time_mult numeric(4,2) not null,
  day_mult numeric(4,2) not null,
  queue_mult numeric(4,2) not null,
  venue_baseline numeric(4,2) not null,
  final_cents integer not null
);

-- ============== ROW-LEVEL SECURITY ==============
alter table public.profiles enable row level security;
alter table public.venues enable row level security;
alter table public.venue_users enable row level security;
alter table public.queue enable row level security;
alter table public.bids enable row level security;
alter table public.transactions enable row level security;

create policy "users read own profile" on public.profiles
  for select using (auth.uid() = id);

create policy "venues are publicly readable" on public.venues
  for select using (is_active = true);

create policy "venue members read venue_users" on public.venue_users
  for select using (
    user_id = auth.uid() or
    exists (select 1 from venue_users vu where vu.venue_id = venue_users.venue_id and vu.user_id = auth.uid())
  );

create policy "queue is publicly readable" on public.queue
  for select using (true);

create policy "authenticated users can place bids" on public.queue
  for insert with check (auth.uid() = user_id);

create policy "users read own transactions" on public.transactions
  for select using (user_id = auth.uid());
