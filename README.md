# Jukey

A bar music bidding app. Customers scan a QR code, browse a song catalog, and bid to play their song next. The highest bid wins the queue position.

See [SPEC.md](./SPEC.md) for the full build spec.

## Status: Sprint D (perf, polish, launch) complete — production-ready ✱

What works end of Sprint D:
- Everything from Sprints A + B + C.
- **Brand visual identity** — magenta primary (`hsl(322 88% 52%)`), warm
  neutral surface, tighter typography. Customer flow + marketing pages
  updated. Player retains dark surface with magenta accent.
- **`<FirstTimeOverlay>`** — three-step intro on the customer&apos;s first
  visit to any venue. localStorage-dismissed permanently after first close.
- **Outbid banner + own-bid highlight** — server-side detects the user&apos;s
  recent `is_outbid` bids on this venue (last 10 min) and shows a persistent
  card with the new top bid + "Re-outbid →" CTA. In the live queue, the
  user&apos;s own row is highlighted in magenta with a "you" badge.
- **Loading skeletons** — `loading.tsx` at `/v/[slug]`, `/v/[slug]/search`,
  `/dashboard`. No more blank flashes on first paint.
- **Lightweight i18n** — `lib/i18n.ts` (client-safe string lookup) +
  `lib/i18n-server.ts` (locale resolution from headers / cookie). EN + PT-PT
  for the customer flow (venue page, overlay, queue copy, error messages
  in BidForm). `<LocaleSwitch>` toggle in the venue header.
- **PWA**: dynamic icon (`/icon`), Apple touch icon, manifest.webmanifest
  with theme-color magenta. Add-to-home-screen works.
- **Open Graph cards** — global `/opengraph-image` + per-venue
  `/v/[slug]/opengraph-image-<hash>` generated via `next/og` ImageResponse.
  WhatsApp / Twitter previews carry the venue name and the brand gradient.
- **Synthetic load test** — `pnpm load-test --users=20 --bids-per-user=3
  --venue-slug=otttos-bar` creates N test users, ramps concurrent bids,
  reports p50/p95/p99 latency and reconciles every test user&apos;s balance
  at the end.
- **`docs/PRE-LAUNCH.md`** — single yes/no checklist Otto runs through
  before pointing the first customer at the first venue. If any answer
  is no, don&apos;t launch.

### Deferred (per user scope decisions)

- **Lighthouse iteration** — bundles within budget (185 KB on /v/[slug]);
  run Lighthouse against the Vercel preview to confirm 90+ mobile perf.
- **Friends-and-family test** — pre-launch manual activity.
- **Full next-intl migration** — admin + venue dashboard stay English.
- **Bulk QR PDF + Weekly summary emails + live backup restore** —
  documented but not built.

✱ Production-ready against [SPEC-PROD.md §8](./SPEC-PROD.md):

1. **Money**: `reconcile_user_balance` returns drift=0 for all known users.
2. **Auth**: 22/22 RLS assertions pass against the live cloud DB.
3. **Reliability**: heartbeat cron + offline banner + 5-level error boundaries + auto-recovery on player.
4. **Operations**: refund / skip / pause / payout / token gen — all from admin without code.
5. **Performance**: bundle budget OK; Lighthouse pending Vercel preview.
6. **UX**: brand polish + first-time overlay + outbid banner + own-bid highlight + loading skeletons; F&F test pending.
7. **Observability**: Sentry + PII scrubber (6 tests) + `x-request-id` on every response + Pino structured logs.
8. **Documentation**: README + SPEC + SPEC-PROD + OPS-runbook + OPS-restore + OPS-onboarding + PRE-LAUNCH + pilot-night + deploy.
9. **Stripe**: live keys + webhook idempotency verified; real €1 round-trip pending in PRE-LAUNCH.
10. **Backups**: Pro plan + daily snapshots active; restore drill pending pre-pilot.

## Status: Sprint C (operations & venue support) complete

What works end of Sprint C:
- Everything from Sprints A + B.
- **Venue pause / re-open** on `/admin/venues` — flips `is_active`. Paused
  venues stop accepting bids and the customer page 404s, but data + queue
  history are preserved.
- **`/admin/queue?venueId=X`** — view current queue + last 100
  played/skipped songs per venue. Skip-with-refund any active row (calls
  new `admin_skip_queue` SQL function which marks `skipped`, refunds the
  customer's bid as `admin_refund`, and logs the reason). Block-this-song
  button puts the song in `venue_song_blocklist` AND refund-skips any
  active rows of it (new `admin_block_song` RPC).
- **`/admin/players`** now shows a per-venue heartbeat table. Green = seen
  in last 2 min, amber = 2-10 min, red = older / never seen. Token
  management is the section below.
- **Migration 0011** — `admin_skip_queue(venue, queue, reason)` and
  `admin_block_song(venue, song, reason, by)`.
- **`docs/OPS-runbook.md`** — canonical "symptom → diagnose → fix →
  follow-up" doc covering customer complaints, venue issues, Stripe
  Connect, DB emergencies, deploys, Sentry alerts.
- **`docs/OPS-onboarding.md`** — end-to-end venue setup runbook: pre-arrival
  prep, on-site checklist, kiosk-mode instructions per device (Mac mini /
  Android Chrome / iPad Safari Guided Access), staff briefing, owner
  training script, post-night sweep, decommissioning.

### Deferred from Sprint C (per user instruction)

- **Weekly venue revenue summary emails** — needs Resend account + a
  09:00-Mon-Lisbon cron. Not blocking pilot; owners see revenue on
  `/dashboard`.
- **Bulk QR PDF (50 stickers + 20 coasters + 5 posters)** — current
  `/admin/qr/[venueId]` print sheet covers MVP. Bulk generator is a
  Sprint D / post-launch nicety.

## Status: Sprint B (reliability & error handling) complete

What works end of Sprint B:
- Everything from Sprint A.
- **Structured logging** (Pino) at every API route, with PII redaction. JSON
  in production (Vercel log drains parse), prettified in dev. `lib/log.ts`
  exports `logger(request)` which auto-binds `request_id` from middleware.
- **`x-request-id` on every request** — middleware (edge) generates a random
  id, forwards it via request + response headers, customer error UIs surface
  the digest so support can correlate with logs.
- **React error boundaries** at five levels: `app/global-error.tsx`,
  `app/error.tsx`, plus `(customer)`, `(venue)`, `(admin)` route groups, and
  a separate `apps/player/app/error.tsx` that auto-retries every 10s (TV is
  unattended). All Sentry-capture with a `boundary` tag.
- **`/status`**: live health checks against Supabase, Stripe live API, and
  the YouTube Data API. JSON endpoint at `/api/status`, HTML page at
  `/status` auto-refreshes every 30s. Returns 503 if any check fails so
  uptime monitors can ping it.
- **Player heartbeat alerting** — Vercel cron `/api/cron/player-offline-check`
  runs every minute, calls `stale_player_venues(2 min)` RPC, filters by
  current local time inside `opening_hours`, captures a Sentry event tagged
  `player_offline` per affected venue. Sentry mobile push notifies operator.
  Cron is gated by `x-vercel-cron` header in production or `CRON_SECRET`
  bearer token in dev.
- **Audio test button** — `<AudioTestButton>` plays a 440Hz Web Audio tone.
  On the "Start the night" pre-roll AND in the player header (non-TV mode).
  Bartender verifies speakers without waiting for a real bid.
- **Network resilience** — `<OfflineBanner>` mounted in both web + player
  root layouts; `BidForm`, `BundleButtons`, `SetupForm` all catch
  `TypeError: fetch failed` and show recoverable messages.
- **Race condition UX** — `BidForm` distinguishes "below floor" from "outbid
  mid-flight" using `current_top` in the API response; user sees "someone
  bid €5 a split second before you" rather than a generic min-required error.
- **Empty states** — customer-facing queue empty + search-with-no-input
  show actionable copy, not "no data".
- **Migration 0010** — `stale_player_venues(threshold)` RPC.
- **12 web unit tests** (Pino + Sentry scrubber + opening_hours math) all
  passing alongside the existing 28 shared tests.

## Status: Sprint A (production hardening — money/auth/data) complete

What works end of Sprint A:
- Everything from Sprints 0–6 (MVP) plus the production-hardening pass.
- **Brand rename**: all user-facing "Bidly" copy → **Jukey**. Internal package
  name `@bidly/shared` and the `bidly_player_token` cookie are deliberately
  unchanged (internal-only, would force re-pairing for zero user benefit).
- **Migration 0008 (money hardening)**:
  - `processed_webhooks` table — Stripe `event.id` deduplication.
  - `mark_webhook_processed` RPC — primary-key collision returns
    `duplicate=true`; verified safe under 5 concurrent deliveries.
  - `reconcile_user_balance(uuid)` — recomputes balance from transactions;
    returns drift.
  - `money_summary(start, end)` — platform-wide totals for `/admin/money`.
- **Migration 0009 (RLS hardening)**: RLS enabled on `player_tokens`,
  `venue_payouts`, `processed_webhooks`, `pricing_audit`, `staff_codes`,
  `venue_player_status`, `venue_song_blocklist`, `venue_artist_blocklist`,
  `songs`. Permissive `select` policy on `songs` (catalog cache). Self-read
  on `bids`. Everything else: locked to service-role.
- **Webhook handler is now idempotent**: `mark_webhook_processed` runs
  before `grant_credits` in `/api/webhooks/stripe`. Combined with the
  payment-intent-keyed dedup inside `grant_credits`, double-credit is
  unreachable.
- **`/admin/money`**: today / 24h / 7d / 30d totals across credits purchased,
  bid spend, refunds, net gross + per-venue breakdown.
- **`/admin/users` reconcile**: one-click recompute of any user&apos;s
  expected vs actual balance; surfaces drift.
- **Sentry PII scrubber** (`apps/web/lib/sentry-scrub.ts`) with 6 unit tests
  covering emails (incl. URL-encoded), Stripe IDs (pi/tr/sk/whsec/acct),
  phones, and PII-named keys in payloads.
- **Live RLS smoke test** (`pnpm rls:check`) — 22 assertions against the
  cloud DB cover anon + cross-tenant read attempts and self-read
  positive controls.
- **`/privacy` + `/terms`** with GDPR-aware text linked from the marketing
  footer.
- **Bundle audit**: post-build grep of `apps/web/.next/static` for `sk_`,
  `service_role`, `STRIPE_SECRET`, `whsec_`, and DB password → zero hits.
- **URL PII audit**: no email/phone in query parameters anywhere.
- **`pnpm backup`** + `docs/OPS-restore.md` — manual SQL dump script and
  full restore runbook (Supabase auto-snapshot + manual-dump paths).

### Production-readiness gates still open

- **Live backup restore test** — requires Supabase Pro upgrade. Procedure
  documented in `docs/OPS-restore.md`; once Pro is active we restore to a
  test project, run `pnpm rls:check` against it, and tear down.
- **Live Sentry event with PII scrubbed** — requires Sentry DSN
  provisioned. The scrubber is verified by unit tests; end-to-end check is
  one curl against /api/bids with bad input once DSN is set.

## Status: Sprint 6 complete

What works end of Sprint 6:
- Everything from Sprints 0–5 (web app, customer PWA, venue dashboard, admin, marketing, QR)
- **Migration 0005**: `player_tokens` (SHA-256 hashed bearer tokens, one per device),
  `venue_player_status` (heartbeat row), and atomic queue ops — `claim_next_queue` (locks the
  top queued row, transitions to `playing`), `complete_playing`, `skip_playing`,
  `heartbeat_player`. All RPCs are service-role only.
- **`apps/player/`** — a separate Next.js 15 app sharing the same backend. Dev server on
  port 3001 (`pnpm --filter player dev`).
- **`/[slug]/setup`** — bartender pastes the token; we set an HTTPOnly long-lived cookie.
- **`/[slug]`** — server checks the cookie maps to this venue, renders the `<PlayerView>`
  client component. "Start the night" button unlocks browser autoplay; from then on the
  player auto-advances. YouTube IFrame Player API embeds the video; `onStateChange == ENDED`
  triggers `complete_playing` + `claim_next_queue` automatically.
- **Realtime + idle pickup**: Supabase Realtime subscription on `public.queue` filtered by
  `venue_id` refreshes the "up next" sidebar live, and if the player is idle when a new bid
  lands it picks it up within seconds.
- **TV mode**: append `?display=tv` for a controls-hidden, big-text patron-facing layout.
- **Heartbeat**: every 30s the player POSTs to `/api/player/heartbeat`, updating
  `venue_player_status.last_heartbeat_at` so ops can spot stalled devices.
- **Admin**: `/admin/players?venueId=...` generates tokens (raw value shown once, only the
  hash stored), lists existing tokens with last-seen, and revokes.

## Status: Sprint 5 complete

What worked end of Sprint 5:
- Everything from Sprints 0–4 (customer PWA, venue dashboard, admin + payouts)
- **Marketing site**: `/`, `/how-it-works`, `/for-bars` with a shared marketing layout and
  footer. Real copy, not Lorem.
- **QR codes**: `/api/qr?url=...&format=png|svg&size=...` generates a QR for any URL.
  `/admin/venues` now has per-venue PNG download + a "Print sheet" link. `/admin/qr/[venueId]`
  renders an A4-print-styled grid of QR cards (default 6, configurable up to 24) ready for
  table tents — uses `@media print` to hide the toolbar.
- **Deploy runbook** at [docs/deploy.md](./docs/deploy.md) — end-to-end Vercel + Supabase Cloud +
  Stripe live mode + YouTube Data API + Sentry setup, plus a 10-step post-deploy smoke test.
- **Pilot night runbook** at [docs/pilot-night.md](./docs/pilot-night.md) — T-24h pre-flight
  checklist, day-of operations cadence, post-night review template, failure-mode table, and
  abort criteria.

## Status: Sprint 4 complete

What worked end of Sprint 4:
- Everything from Sprints 0–3 (customer PWA, venue dashboard, Stripe Connect onboarding)
- **Migration 0004** — admin RPCs: `admin_refund`, `compute_payout` (pure preview),
  `create_payout` (writes a `venue_payouts` row with overlap check), `mark_payout_paid`.
- **`/admin`** — counts (venues / active / users), today + all-time gross, last 20 transactions.
- **`/admin/venues`** — search by slug/name/city, filter by active/inactive/pilot; join-code
  regenerate still works.
- **`/admin/users`** — email search; opening a user shows their balance, transaction history,
  and an inline refund form that calls `admin_refund`. Refunds credit the user&apos;s balance
  but leave any queued rows alone (cleanest MVP).
- **`/admin/payouts`** — pick venue + period → preview breakdown (gross / outbid refunds / net /
  venue share / staff kickback / platform share) → commit as `pending` payout. Pilot venues get
  100% to venue automatically. Period overlap with any existing payout is rejected by SQL. Past
  payouts list with inline "Mark paid" form that takes a Stripe transfer ID.
- **`/admin/pricing`** — per-venue audit table (last 100 rows from `pricing_audit`) plus inline
  override of `learned_multiplier`.

## Status: Sprint 3 complete

What worked end of Sprint 3:
- Everything from Sprints 0–2 (customer PWA: search, bid, wallet, realtime queue, Stripe credits)
- **Migration 0003** — auto-creates a `public.profiles` row on every new `auth.users` insert via
  trigger; adds a `join_code` to `venues` (auto-generated 10-char code); adds `claim_venue` and
  `regenerate_join_code` RPCs; fixes the recursive RLS policy on `venue_users` via a
  SECURITY DEFINER helper.
- **Venue owner onboarding (self-signup with join code)** — admin shares
  `/dashboard/join?code=ABCDEF1234`, owner signs in via magic-link, claim_venue inserts a
  `venue_users` row with role `owner`.
- **Dashboard shell** (`/dashboard/*` layout with nav) gated by middleware + per-venue access
  checks in `lib/venue.ts`. Uses the service-role admin client server-side after explicit
  membership verification.
- **`/dashboard`** — today/week/month revenue cards + 14-day Recharts bar chart computed from
  `transactions` (bid_spend + outbid_refund).
- **`/dashboard/settings`** — base price, max bid cap, per-day opening hours (Mon-Sun
  open/close with a "Closed" toggle).
- **`/dashboard/blocklist`** — add/remove artist blocks; view venue's blocked songs.
- **`/dashboard/staff`** — create/deactivate staff kickback codes.
- **`/dashboard/payouts`** — Stripe Connect Express onboarding via `/api/stripe/connect/onboard`
  (creates the account, returns an account link). `return_url` hits `/api/stripe/connect/return`
  which re-probes Stripe and bounces back to the dashboard. Past payouts table is in place but
  empty until Sprint 4 wires the payout job.
- **Admin: join codes visible** on `/admin/venues` with a one-click regenerate.

## Status: Sprint 2 complete

What worked end of Sprint 2:
- Everything from Sprints 0–1 (workspace, auth, route groups, pricing, schemas, RLS, search API,
  venue creation, customer venue page)
- **Atomic `place_bid` SQL function** in `0002_place_bid.sql` implementing per-song auction
  bidding: first bid creates the queue row, subsequent higher bids refund the displaced bidder
  in full (the spec-nominated MVP refund policy)
- **`grant_credits` SQL function** — idempotent by `stripe_payment_intent_id` so webhook retries
  are safe
- **`POST /api/bids`** — validates with `PlaceBidSchema`, computes the floor / outbid threshold
  server-side, calls `place_bid` via the service-role client
- **`POST /api/checkout`** — creates a Stripe Checkout Session for a `CREDIT_BUNDLES` price,
  with venueSlug round-tripped in the success URL
- **`POST /api/webhooks/stripe`** — Stripe-signature verified, grants credits on
  `checkout.session.completed` via the `grant_credits` RPC
- **`/v/[slug]`** — server-rendered shell + `<LiveQueue>` client component subscribed to
  `postgres_changes` on `public.queue` filtered by venue_id (re-fetches on any change)
- **`/v/[slug]/search`** — auth-gated, debounced (350ms) client search hitting `/api/search`,
  with a "Bid" CTA on each result
- **`/v/[slug]/bid/[externalId]`** — auth-gated bid screen with slider, live floor / outbid display,
  balance check, and routes to `/wallet` on insufficient credits
- **`/v/[slug]/wallet`** — balance, bundle buttons posting to `/api/checkout`, success/cancel banners

### Known spec discrepancies fixed in code

- `timeMult` in SPEC §6 had `if (hour < 19) return 0.7` before the 0-3am peak,
  making the peak unreachable. Reordered — see comments in `pricing.ts`.
- The Wed-9pm acceptance test (`€0.50`) only holds at hour 9 (i.e. 9am).
  Both hour 9 and hour 21 are covered in `pricing.test.ts` with explicit notes.

## Project layout

```
jukey/
├── apps/
│   ├── web/                # Next.js 15 (App Router) — customer PWA + venue dashboard + admin + marketing
│   └── player/             # Next.js 15 — in-venue YouTube player
├── packages/
│   ├── shared/             # Shared Zod schemas, pricing algorithm, domain types (stubs until Sprint 1)
│   └── db/
│       └── migrations/     # Postgres / Supabase migrations (canonical)
└── supabase/
    ├── config.toml         # Local Supabase CLI config
    └── migrations/         # Mirror of packages/db/migrations (required by Supabase CLI)
```

## Prerequisites

- Node 20+ (tested on Node 24)
- pnpm 10+
- [Supabase CLI](https://supabase.com/docs/guides/cli) (for local DB)
- Docker (the Supabase CLI uses it)
- A Stripe account (test mode is fine)
- A YouTube Data API v3 key

## Local setup

```bash
# 1. Install
pnpm install

# 2. Copy env template and fill in
cp .env.example apps/web/.env.local

# 3. Start Supabase locally (boots Postgres + Auth + Realtime + Studio)
supabase start

# 4. Apply migrations (resets the local DB and runs supabase/migrations/*)
supabase db reset

# 5. Run the web app
pnpm dev
# Open http://localhost:3000
```

`supabase start` prints the local URL and anon key — paste those into `apps/web/.env.local`.

## Env vars

See `.env.example` at the repo root. The web app reads from `apps/web/.env.local`. Keys:

| Var | Purpose |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL (local: `http://127.0.0.1:54321`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role key (server-only, never expose) |
| `STRIPE_SECRET_KEY` | Stripe secret (server) |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook signing secret |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Stripe pk |
| `YOUTUBE_API_KEY` | YouTube Data API v3 key |
| `NEXT_PUBLIC_SENTRY_DSN` | Sentry DSN (omit to disable Sentry) |
| `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN` | Sentry source-map upload at build time |
| `NEXT_PUBLIC_APP_URL` | Public base URL for auth callbacks |
| `ADMIN_EMAILS` | Comma-separated emails allowed on `/admin` |

## Routes

```
/                              (marketing) landing
/for-bars                      (marketing)
/how-it-works                  (marketing)

/v/[venueSlug]                 (customer) venue PWA entry
/v/[venueSlug]/queue
/v/[venueSlug]/search
/v/[venueSlug]/wallet

/dashboard                     (venue) — auth required
/dashboard/settings
/dashboard/blocklist
/dashboard/staff
/dashboard/payouts

/admin                         (admin) — auth + ADMIN_EMAILS allowlist
/admin/venues
/admin/users
/admin/pricing

/auth/login
/auth/magic-link
/auth/callback                 OAuth/magic-link code exchange
```

## Regenerating Supabase types

After any schema change:

```bash
supabase gen types typescript --local > apps/web/types/database.ts
```

When linked to a remote project, use `--linked` instead of `--local`.

## Deploy (Vercel)

1. Create a Vercel project pointed at this repo, root directory `apps/web`.
2. Set the env vars above in the Vercel dashboard.
3. Set the build command to `cd ../.. && pnpm install && pnpm --filter web build`.
4. Push to `main`. Vercel handles the rest.

## Tests

```bash
pnpm -r test                       # unit tests (pricing, schemas)
supabase test db                   # RLS pgTAP tests (requires `supabase start`)
pnpm --filter web typecheck        # type check
pnpm --filter web lint             # eslint
pnpm --filter web build            # full build
```

## Stripe webhook setup (dev)

```bash
# Install the Stripe CLI, then:
stripe login
stripe listen --forward-to http://localhost:3000/api/webhooks/stripe
# Copy the printed whsec_... into apps/web/.env.local as STRIPE_WEBHOOK_SECRET
```

## Running both apps locally

```bash
# Terminal 1
pnpm --filter web dev        # http://localhost:3000

# Terminal 2
pnpm --filter player dev     # http://localhost:3001

# Terminal 3 (Stripe webhook tunnel for credit purchases)
stripe listen --forward-to http://localhost:3000/api/webhooks/stripe
```

Both apps share `apps/web/.env.local` style env vars. The player needs at minimum
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`
(create `apps/player/.env.local` with those, plus `NEXT_PUBLIC_PLAYER_URL` and
`NEXT_PUBLIC_APP_URL` for cross-link rendering).

## What's done

The MVP from [SPEC.md](./SPEC.md) ships at the end of Sprint 6. Logical follow-ups not yet
in the spec:
- Replace YouTube with a B2B-licensed source (Soundtrack Your Brand / 7digital) — SPEC §2 calls
  this out as the post-validation move.
- Auto-execute Stripe Transfers from `/admin/payouts` once a payout is committed.
- Wire `pricing_audit` rows from `/api/bids` so `/admin/pricing` has data to show.
- Email/SMS for outbid alerts (SPEC §10 OOS, but the obvious next step once a pilot generates
  enough activity to make it worth it).
- Web push (also SPEC §10 OOS for v1).
