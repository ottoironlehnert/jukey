# Bar Music Bidding App — Build Spec

**Working name:** TBD (suggestions: Bidly, Outbid, Loud, Cue, Plug — placeholder `bidly` throughout)
**Status:** Pre-MVP, ready to start build
**Target launch:** First pilot venue live within 6 weeks
**Repo strategy:** Single Next.js app (shared codebase for customer PWA + venue dashboard + admin + marketing). Player app is a separate sibling app sharing the same backend.

---

## 1. What we're building

A web app where customers in a bar scan a QR code on their table, browse a song catalog, and bid to play their song next. The highest bid wins the queue position. Bidding is live and visible — if someone outbids you, you can re-outbid them. Venues take 50% of revenue, we take the rest. No native apps. PWA only.

This spec covers the **shared codebase** (4 user-facing surfaces in one repo). The **in-venue player** is a separate small app to be built immediately after, but the backend and data model in this spec must support it from day one.

---

## 2. Tech stack (decisions baked in)

| Layer | Choice | Why |
|---|---|---|
| Framework | Next.js 15 (App Router) | Best-in-class React, server components, edge runtime, Vercel deploy in one command |
| Language | TypeScript (strict mode) | Non-negotiable |
| Styling | Tailwind CSS + shadcn/ui | Speed of build, consistent design system |
| Backend | Supabase (Postgres + Auth + Realtime + Storage) | Realtime is critical for live bidding. Auth, DB, and pub/sub in one. |
| Payments | Stripe (Checkout for customers, Connect for venue payouts) | Standard. Connect handles the 3-way money split. |
| Hosting | Vercel (web), Supabase Cloud (DB) | Zero-config, scales |
| Package manager | pnpm | Faster, disk-efficient |
| Validation | Zod | Shared schemas client↔server |
| Client state | TanStack Query | Standard for server-state caching |
| Forms | react-hook-form + Zod | Standard |
| Music source (MVP) | YouTube IFrame Player API + YouTube Data API v3 | Free, broad catalog, accepted legal risk for pilot. Replace with B2B-licensed source (Soundtrack Your Brand / 7digital) post-validation. |
| Realtime player ↔ backend | Supabase Realtime channels | Same backend, no extra infra |
| Observability | Vercel Analytics + Sentry | Free tier sufficient for MVP |
| i18n | next-intl | Portuguese first, English second, then per-city |

---

## 3. Repository structure

```
bidly/
├── apps/
│   ├── web/                         # The main Next.js app (this spec)
│   │   ├── app/
│   │   │   ├── (marketing)/         # Public marketing site
│   │   │   │   ├── page.tsx         # Landing
│   │   │   │   ├── for-bars/page.tsx
│   │   │   │   └── how-it-works/page.tsx
│   │   │   ├── (customer)/
│   │   │   │   └── v/[venueSlug]/   # Customer PWA — entry after QR scan
│   │   │   │       ├── page.tsx
│   │   │   │       ├── queue/page.tsx
│   │   │   │       ├── search/page.tsx
│   │   │   │       └── wallet/page.tsx
│   │   │   ├── (venue)/
│   │   │   │   └── dashboard/       # Bar owner dashboard
│   │   │   │       ├── page.tsx     # Revenue overview
│   │   │   │       ├── settings/page.tsx
│   │   │   │       ├── blocklist/page.tsx
│   │   │   │       ├── staff/page.tsx
│   │   │   │       └── payouts/page.tsx
│   │   │   ├── (admin)/
│   │   │   │   └── admin/           # Otto + Zion's view (auth-gated)
│   │   │   │       ├── page.tsx
│   │   │   │       ├── venues/page.tsx
│   │   │   │       ├── users/page.tsx
│   │   │   │       └── pricing/page.tsx
│   │   │   ├── auth/
│   │   │   │   ├── login/page.tsx
│   │   │   │   ├── magic-link/page.tsx
│   │   │   │   └── callback/route.ts
│   │   │   └── api/
│   │   │       ├── bids/route.ts
│   │   │       ├── checkout/route.ts
│   │   │       ├── webhooks/stripe/route.ts
│   │   │       ├── search/route.ts
│   │   │       └── queue/[venueId]/route.ts
│   │   ├── components/
│   │   │   ├── ui/                  # shadcn/ui
│   │   │   ├── customer/
│   │   │   ├── venue/
│   │   │   └── admin/
│   │   ├── lib/
│   │   │   ├── supabase/
│   │   │   │   ├── client.ts
│   │   │   │   ├── server.ts
│   │   │   │   └── middleware.ts
│   │   │   ├── pricing.ts           # Pricing algorithm (see §6)
│   │   │   ├── stripe.ts
│   │   │   ├── youtube.ts           # Catalog fetch
│   │   │   ├── auth.ts
│   │   │   └── utils.ts
│   │   ├── types/
│   │   │   ├── database.ts          # Generated from Supabase
│   │   │   └── domain.ts            # Domain types
│   │   └── middleware.ts            # Route protection
│   │
│   └── player/                      # Separate small app (next sprint, NOT this spec)
│       └── (placeholder, scaffolded but empty for now)
│
├── packages/
│   ├── shared/                      # Shared types, pricing, validators
│   │   ├── pricing.ts
│   │   ├── schemas.ts               # Zod schemas
│   │   └── types.ts
│   └── db/
│       └── migrations/              # Supabase migrations (SQL)
│
├── .env.example
├── package.json
├── pnpm-workspace.yaml
├── turbo.json                       # Optional, only if monorepo benefits emerge
└── README.md
```

**Note for Claude Code:** Set up as pnpm workspace from day 1, even with one app. Adding the `player` app later is trivial that way.

---

## 4. Database schema (Postgres / Supabase)

Run these as a single migration file: `packages/db/migrations/0001_init.sql`.

```sql
-- ============== EXTENSIONS ==============
create extension if not exists "uuid-ossp";
create extension if not exists "pgcrypto";

-- ============== USERS ==============
-- Supabase manages auth.users. We extend with a profile table.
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
  slug text unique not null,                 -- URL-friendly: "guilty-lisbon"
  name text not null,
  address text,
  city text not null default 'Lisbon',
  country text not null default 'PT',
  timezone text not null default 'Europe/Lisbon',

  -- Pricing
  base_price_cents integer not null default 150,    -- €1.50
  max_bid_cents integer not null default 5000,      -- €50 cap per bid
  learned_multiplier numeric(4,2) not null default 1.0,

  -- Revenue
  rev_share_venue numeric(4,3) not null default 0.500,    -- 50% to venue
  rev_share_bartender numeric(4,3) not null default 0.050, -- 5% from our share to staff

  -- Stripe
  stripe_connect_account_id text,

  -- Status
  is_active boolean not null default true,
  is_pilot boolean not null default true,    -- true = 100% to venue (free trial)
  pilot_ends_at timestamptz,

  -- Operations
  opening_hours jsonb,                        -- {mon: {open: "18:00", close: "02:00"}, ...}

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
  code text not null,                         -- e.g. "JOAO" — short, memorable
  staff_name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (venue_id, code)
);

-- ============== SONGS ==============
create table public.songs (
  id uuid primary key default uuid_generate_v4(),
  external_id text unique not null,           -- YouTube video ID for MVP
  source text not null default 'youtube',
  title text not null,
  artist text not null,
  duration_seconds integer not null,
  thumbnail_url text,
  banned_globally boolean not null default false,  -- offensive content, etc.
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

-- Artist-level blocklist (e.g. "no reggaeton")
create table public.venue_artist_blocklist (
  venue_id uuid not null references public.venues(id) on delete cascade,
  artist text not null,
  blocked_at timestamptz not null default now(),
  primary key (venue_id, artist)
);

-- ============== QUEUE ==============
create type public.queue_status as enum (
  'queued',      -- in line, waiting
  'playing',     -- currently playing
  'played',      -- finished successfully
  'skipped',     -- venue/admin skipped
  'cancelled',   -- user cancelled before play
  'refunded'     -- refunded due to failure
);

create table public.queue (
  id uuid primary key default uuid_generate_v4(),
  venue_id uuid not null references public.venues(id) on delete cascade,
  song_id uuid not null references public.songs(id),
  user_id uuid not null references public.profiles(id),
  staff_code_id uuid references public.staff_codes(id),  -- if customer entered a code

  current_bid_cents integer not null,
  original_bid_cents integer not null,
  status queue_status not null default 'queued',

  queued_at timestamptz not null default now(),
  started_playing_at timestamptz,
  finished_at timestamptz
);

create index idx_queue_venue_status on public.queue(venue_id, status);
create index idx_queue_venue_bid on public.queue(venue_id, status, current_bid_cents desc, queued_at asc);

-- ============== BIDS (audit trail) ==============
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
  'credit_purchase',  -- user bought credits
  'bid_spend',        -- credits spent on a bid
  'outbid_refund',    -- credits returned when outbid (if policy = refund)
  'admin_refund',     -- admin/support refund
  'venue_payout',     -- payout to venue
  'staff_kickback'    -- payout to staff
);

create table public.transactions (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references public.profiles(id),
  venue_id uuid references public.venues(id),
  queue_id uuid references public.queue(id),
  type transaction_type not null,
  amount_cents integer not null,             -- positive = credit, negative = debit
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

-- ============== PRICING AUDIT (for algorithm tuning) ==============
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

-- Profiles: users can read their own; admin can read all
create policy "users read own profile" on public.profiles
  for select using (auth.uid() = id);

-- Venues: public read for active venues
create policy "venues are publicly readable" on public.venues
  for select using (is_active = true);

-- Venue users: only members can read venue_users
create policy "venue members read venue_users" on public.venue_users
  for select using (
    user_id = auth.uid() or
    exists (select 1 from venue_users vu where vu.venue_id = venue_users.venue_id and vu.user_id = auth.uid())
  );

-- Queue: public read (everyone sees the queue), insert by authenticated users
create policy "queue is publicly readable" on public.queue
  for select using (true);

create policy "authenticated users can place bids" on public.queue
  for insert with check (auth.uid() = user_id);

-- Transactions: users see their own only
create policy "users read own transactions" on public.transactions
  for select using (user_id = auth.uid());

-- NB: admin role bypass policies to be added once we define an admin role claim
```

**Note for Claude Code:** Generate `types/database.ts` from this schema using `supabase gen types typescript`. Re-run after any schema change.

---

## 5. Domain types & Zod schemas

Place in `packages/shared/schemas.ts`:

```typescript
import { z } from 'zod';

export const VenueSlug = z.string().min(2).max(64).regex(/^[a-z0-9-]+$/);

export const PlaceBidSchema = z.object({
  venueId: z.string().uuid(),
  songExternalId: z.string().min(1),
  bidCents: z.number().int().min(50).max(5000),      // €0.50 - €50
  staffCode: z.string().min(2).max(20).optional(),
});

export const PurchaseCreditsSchema = z.object({
  amountCents: z.number().int().refine(v => [600, 1200, 2500, 5000].includes(v), {
    message: 'Must be a valid credit bundle',
  }),
});

export const SearchSchema = z.object({
  query: z.string().min(1).max(100),
  venueId: z.string().uuid(),
});

// Bundle options (matches TouchTunes-style):
// €6 = 600 credits, €12 = 1200, €25 = 2500 (+ 100 bonus), €50 = 5000 (+ 500 bonus)
export const CREDIT_BUNDLES = [
  { priceCents: 600, creditsCents: 600, label: '€6 = 4 songs' },
  { priceCents: 1200, creditsCents: 1200, label: '€12 = 8 songs' },
  { priceCents: 2500, creditsCents: 2700, label: '€25 = 18 songs (+€2 bonus)' },
  { priceCents: 5000, creditsCents: 5500, label: '€50 = 36 songs (+€5 bonus)' },
] as const;
```

---

## 6. Pricing algorithm module

Place in `packages/shared/pricing.ts`. Importable from both server (compute current floor) and client (preview "your bid would be...").

```typescript
type Venue = {
  basePriceCents: number;
  learnedMultiplier: number;
  timezone: string;
};

type PricingContext = {
  venue: Venue;
  now: Date;
  queueDepth: number;
};

const TIME_MULTIPLIERS: Array<{ untilHour: number; mult: number }> = [
  { untilHour: 19, mult: 0.7 },
  { untilHour: 22, mult: 1.0 },
  { untilHour: 24, mult: 1.5 },
  { untilHour: 3,  mult: 2.0 },   // 0-3am
  { untilHour: 24, mult: 1.2 },   // fallback
];

const DAY_MULTIPLIERS = [1.0, 0.6, 0.6, 0.7, 0.9, 1.3, 1.5];  // Sun-Sat

function timeMult(hour: number): number {
  if (hour < 19) return 0.7;
  if (hour < 22) return 1.0;
  if (hour < 24) return 1.5;
  if (hour < 3)  return 2.0;
  return 1.2;
}

function queueMult(depth: number): number {
  if (depth <= 2) return 1.0;
  if (depth <= 4) return 1.0;
  if (depth <= 6) return 1.25;
  if (depth <= 8) return 1.5;
  return 1.75;
}

function snapTo50Cents(cents: number): number {
  return Math.round(cents / 50) * 50;
}

export function computeFloor(ctx: PricingContext): number {
  const hour = ctx.now.getHours();
  const day = ctx.now.getDay();

  const raw =
    ctx.venue.basePriceCents *
    timeMult(hour) *
    DAY_MULTIPLIERS[day] *
    queueMult(ctx.queueDepth) *
    ctx.venue.learnedMultiplier;

  const snapped = snapTo50Cents(raw);
  return Math.max(50, Math.min(1500, snapped));  // €0.50 - €15.00 clamp
}

export function minOutbidCents(currentTopCents: number): number {
  if (currentTopCents < 200)  return currentTopCents + 50;
  if (currentTopCents < 500)  return currentTopCents + 100;
  if (currentTopCents < 1500) return snapTo50Cents(currentTopCents * 1.2);
  return snapTo50Cents(currentTopCents * 1.3);
}
```

**Acceptance test for pricing.ts (write these as unit tests):**
- Wed 9pm, base €1.50, empty queue → €0.70 floor (rounds to €0.50)
- Sat 1am, base €1.50, 10 songs queued → €1.50 × 2.0 × 1.5 × 1.75 = €7.875 → snaps to €8.00
- Min outbid of €1.50 → €2.00
- Min outbid of €5.00 → €6.00 (20% rounded)

---

## 7. Core user flows

### Flow 1: Customer scans QR → places bid

1. Customer scans QR → opens `/v/[venueSlug]` in browser
2. Page server-renders venue info + current queue (Supabase server client)
3. Page subscribes to Supabase Realtime channel `queue:venue:{venueId}`
4. Customer taps "Add a song" → `/v/[slug]/search`
5. Searches → `GET /api/search?q=...&venueId=...` → YouTube Data API → returns 20 results, filtered by venue blocklist
6. Customer taps a song → bid screen shows current floor (from `computeFloor`)
7. Customer adjusts bid slider, taps "Bid €X"
8. If user has credits → debit and insert into `queue` table (atomic Postgres function)
9. If insufficient credits → redirect to Stripe Checkout for bundle purchase, then auto-place bid post-purchase
10. Realtime channel pushes update → all connected clients update queue view
11. If outbid later → user gets push notification (web push) "You've been outbid!"

### Flow 2: Player consumes the queue (next sprint, but support it now)

1. Player web app loads `/player/[venueSlug]` (separate app, same backend)
2. Authenticates as the venue (long-lived token, separate from user auth)
3. Subscribes to `queue:venue:{venueId}` Realtime channel
4. Plays next `status='queued'` item ordered by `current_bid_cents DESC, queued_at ASC`
5. Marks as `playing` (atomic update). Triggers Realtime push.
6. On song end → marks as `played`, picks next
7. Heartbeats to `venue_player_status` table every 30s (TODO: add table)

### Flow 3: Venue dashboard

1. Owner logs in via email + password (Supabase auth)
2. Lands on `/dashboard` → sees today's revenue, this week's revenue, this month's
3. Can drill into `/dashboard/payouts` to see payout history
4. `/dashboard/blocklist` — add/remove blocked songs and artists
5. `/dashboard/settings` — adjust base price (within bounds), max bid cap, opening hours
6. `/dashboard/staff` — create staff codes for kickbacks

### Flow 4: Admin

1. Auth-gated to specific email allowlist (Otto, Zion) in middleware
2. `/admin` — network metrics
3. `/admin/venues` — all venues, search/filter, can edit any
4. `/admin/users` — find user, see transactions, issue refund
5. `/admin/pricing` — override pricing on any venue, view `pricing_audit` data

---

## 8. Environment variables (`.env.example`)

```env
# Supabase
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# Stripe
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=

# YouTube
YOUTUBE_API_KEY=

# App
NEXT_PUBLIC_APP_URL=http://localhost:3000
ADMIN_EMAILS=otto@…,zion@…
```

---

## 9. Sprint plan

### Sprint 0 (2 days) — Project setup
- pnpm workspace, Next.js 15 app initialised
- Supabase project created, migrations applied, types generated
- Tailwind + shadcn/ui set up
- Vercel project linked, staging deploy working
- Sentry connected
- Auth wired (login, magic link, callback, middleware)
- Empty route groups (`(marketing)`, `(customer)`, `(venue)`, `(admin)`) rendering "hello world"

### Sprint 1 (week 1) — Foundation
- DB schema in place, RLS policies tested
- Shared `pricing.ts` module with passing unit tests
- Shared Zod schemas
- Venue creation flow (admin only) — manually seed first test venue
- YouTube search API wrapper, basic catalog ingestion (cache fetched songs to DB)
- `/v/[slug]` page renders venue, current queue (static for now)

### Sprint 2 (week 2-3) — Customer PWA: search & bid
- Search UI with debounced queries
- Bid placement UI with live floor display
- Credit balance system + Stripe Checkout integration
- Stripe webhook handler for credit purchase
- Atomic Postgres function: `place_bid(user_id, venue_id, song_external_id, bid_cents)`
- Realtime queue subscription on customer pages
- Outbid logic + refund policy decision (cleanest MVP: outbid customer's credits returned in full)

### Sprint 3 (week 4) — Venue dashboard
- Auth flow for venue owners (email + password)
- Revenue overview (today/week/month) with Recharts
- Blocklist UI (song + artist)
- Settings: base price, max bid, hours
- Staff codes CRUD
- Stripe Connect onboarding flow (link out to Stripe's hosted onboarding)

### Sprint 4 (week 5) — Admin panel + payouts
- Admin auth (allowlist middleware)
- All-venues overview
- User search + refund
- Manual payout trigger
- Basic pricing audit view

### Sprint 5 (week 6) — Pilot launch
- Marketing landing page (basic)
- QR code generator (admin: bulk generate per venue)
- Production deploy, real Stripe keys
- Onboard pilot venue, run for 1 night, iterate

### Sprint 6 (immediately after) — Player app
- New app in `apps/player/`
- Authenticates as venue
- Plays from YouTube embed
- Subscribes to queue, plays next
- TV display mode (queue visible to bar patrons)

---

## 10. Out of scope (do not build in v1)

- Native iOS/Android apps
- Push notifications (use email/SMS for outbid alerts in v1)
- Social features (friends, leaderboards, song requests as gifts)
- Spotify/Apple Music integration
- Multi-language i18n (Portuguese only for MVP)
- Geofencing (rely on QR scan = present at venue)
- Refund disputes flow (manual via admin)
- Analytics for venues beyond basic revenue (no demographics, no song trends in MVP)
- A/B testing framework
- Multi-currency (EUR only)

---

## 11. Open decisions before code starts

These need a 5-minute conversation between Otto, Zion, and Chema before sprint 1:

1. **Outbid refund policy:** Outbid users get full refund (clean UX) or partial / pot stays in venue revenue (better economics)?
2. **Pilot duration:** how long is "free trial" — 14 days, 30 days, X songs played?
3. **Credit bundle structure:** matches §5 above, or different?
4. **Maximum bid cap:** €50 default — too low? €100?
5. **Minimum song cooldown:** same song cannot be re-played within N minutes (60? 120?)
6. **Same-user limit:** max N songs in queue per user at once (2? 3?)
7. **Player authentication:** how does a player device authenticate to a venue? (suggest: long-lived JWT per venue, generated in admin)

---

## 12. First commit checklist for Claude Code

```bash
# Initialize
pnpm init
pnpm add -D turbo typescript
pnpm dlx create-next-app@latest apps/web --typescript --tailwind --app --src-dir false --import-alias "@/*"

# Add dependencies
cd apps/web
pnpm add @supabase/supabase-js @supabase/ssr stripe @stripe/stripe-js zod react-hook-form @hookform/resolvers @tanstack/react-query lucide-react
pnpm add -D @types/node

# shadcn/ui setup
pnpm dlx shadcn@latest init
pnpm dlx shadcn@latest add button input card dialog dropdown-menu form label select sonner table tabs

# Supabase
pnpm add -g supabase
supabase init
supabase start  # local dev
# (Apply migrations from packages/db/migrations/)

# First commit
git init
git add .
git commit -m "feat: initial scaffold per SPEC.md"
```

---

## 13. Repo README must include

- Setup instructions (env vars, Supabase init, Stripe webhook tunnel via Stripe CLI)
- How to run unit tests for `pricing.ts`
- How to seed a test venue
- How to generate a QR code for a venue (admin route or script)
- Deployment instructions (Vercel)

---

**End of spec. Hand to Claude Code with: "Implement this spec, sprint 0 first. Stop after sprint 0 and confirm before moving on."**
