# Jukey — Production Readiness Spec (SPEC-PROD.md)

**Purpose:** Take the working MVP from `SPEC.md` and harden it for real venues, real customers, real money. This is the document Claude Code (or Chema) works from to close the gap between "it works on my laptop" and "it runs reliably at 5 venues across Lisbon."

**Timeline target:** 5-7 working days, structured as 4 mini-sprints. Goal: production-ready by Friday so bar #1 setup happens early next week.

**Critical rule for Claude Code:** Stop after each sprint and verify with Otto before moving to the next. Production hardening is where shortcuts compound into outages. Each sprint must be deployed and smoke-tested before the next begins.

---

## How to use this document

Read all of Section 1 first to understand the operating principles. Then work through Sprints A-D in order. Each sprint has:
- **Goal:** what "done" looks like
- **Tasks:** the actual work, with acceptance criteria
- **Smoke test:** the manual or scripted check that proves it works
- **Exit gate:** what must be true before moving on

Do not skip smoke tests. Smoke tests are the spec.

---

## 1. Operating principles

### 1.1 Production is not "the same code with different env vars"

Production-grade code has different requirements than MVP code:
- Errors are observed, not just thrown
- Failures degrade gracefully, they don't cascade
- Money flows are audited end-to-end
- Operations can recover from the unexpected without code changes
- Customers can self-serve through reasonable failure modes (cards declined, network drops, refunds, abandoned bids)

If you find yourself writing code that "should never fail," ask: what happens if it does? Then write the recovery path.

### 1.2 The five categories of risk

In rough order of severity for Jukey at this stage:

1. **Money-flow bugs** — customer paid, balance didn't update; bid placed, refund didn't fire; venue payout wrong. These erode trust and create direct financial liability. Highest priority.
2. **Auth & data leaks** — customers seeing other customers' data, venues seeing other venues' revenue, RLS misconfigured. Existential.
3. **Outages during venue operating hours** — Friday 11pm crashes are the worst possible failure mode. Reliability during 9pm-3am Lisbon time is non-negotiable.
4. **Content / safety** — offensive content played publicly, a child's data captured, GDPR violations.
5. **Performance & UX degradation** — slow loads, janky animations, confusing error messages. Less urgent but accumulates into churn.

Production hardening addresses all five. Sprint priority reflects this ordering.

### 1.3 What "ready for next week" actually means

Production-ready for Jukey's pilot phase means **safe for 5-10 venues with real money, not safe for 500 venues at scale.** We are not building for Series A scrutiny. We are building so that the first bar owner trusts us, customers don't get fucked over, and Otto doesn't get a 1am WhatsApp saying "the music stopped, what do I do."

Things that are NOT in scope for production hardening this sprint:
- High-availability multi-region deploys
- Load balancer tuning
- Database read replicas
- Advanced caching strategies
- Microservices architecture
- Multi-tenant security audits at the level of HIPAA/SOC2
- 99.99% uptime SLAs

Things that ARE in scope:
- Errors observed and alerted
- Money flows audited and reconcilable
- Auth & RLS rigorously tested
- Database backups working
- Graceful degradation when external services fail
- Monitoring of the player heartbeat
- Customer-facing error messages that don't look like stack traces
- A way to refund customers and fix data without writing code

---

## 2. Pre-flight checklist (do these before Sprint A starts)

These are environmental setup items, not code. Most take 10-30 minutes each.

### 2.1 Stripe live mode

- [ ] Stripe account fully verified (business name, address, tax ID, bank account)
- [ ] Live mode activated
- [ ] Live API keys added to Vercel environment variables (production environment only — never in dev `.env`)
- [ ] Live webhook endpoint registered at `https://jukey.music/api/webhooks/stripe`
- [ ] Live webhook secret stored as `STRIPE_WEBHOOK_SECRET` in Vercel production env
- [ ] Test mode keys still in `.env.local` for development — never mix them

**Important:** events listened on the live webhook should match exactly the events in `SPEC.md §11`:
- `checkout.session.completed`
- `payment_intent.succeeded`
- `payment_intent.payment_failed`
- `charge.refunded`
- `account.updated`
- `transfer.created`
- `transfer.failed`
- `payout.paid`

### 2.2 Supabase production project

- [ ] Confirm production project is separate from dev project (do not share databases)
- [ ] Production project on Pro plan if not already (free tier pauses after 7 days of inactivity — fatal for pilot phase)
- [ ] Daily backups confirmed enabled (Pro plan default)
- [ ] Connection pooling enabled (Supavisor)
- [ ] Service role key only in server-side env vars, never client-side

### 2.3 Domain & deploy

- [ ] `jukey.music` pointed to Vercel
- [ ] HTTPS certificate active (Vercel handles automatically)
- [ ] `www.jukey.music` redirects to apex (or vice versa, pick one and stick to it)
- [ ] Production deploy works, login flow works, basic pages load
- [ ] `NEXT_PUBLIC_APP_URL` set to `https://jukey.music` in production

### 2.4 Observability tooling

- [ ] Sentry project created, DSN added to env vars
- [ ] Sentry source maps uploaded on each deploy (Vercel + Sentry integration)
- [ ] Vercel Analytics enabled
- [ ] Plausible (or similar) added to marketing pages only (not customer flow — performance + privacy)

### 2.5 Communication channels

- [ ] `hello@jukey.music` and `otto@jukey.music` working (forwarding to real inboxes)
- [ ] Sender domain configured for transactional emails (Resend or similar — domain authenticated, SPF + DKIM records added)
- [ ] WhatsApp Business account set up with `+351 [number]`
- [ ] Otto's phone has push notifications enabled for: Sentry alerts, Stripe alerts, WhatsApp Business

---

## 3. Sprint A — Money, auth & data integrity (highest priority)

**Goal:** Real money flows are bulletproof. No customer ever loses credits without recourse. No venue ever sees another venue's data. RLS is verified, not assumed.

**Estimated time:** 1.5-2 days

### 3.1 Money flow audit & reconciliation

The system must be able to answer, for any customer at any time: "How many credits should you have, given all your transactions?" Reconciliation = no drift between expected and actual balance.

#### Tasks

- [ ] **Verify balance integrity:** add a server-side function `reconcileUserBalance(userId)` that recomputes the balance from `transactions` table and compares to `profiles.credit_balance_cents`. Should always match. Add an admin route `/admin/users/[id]/reconcile` to run it manually.
- [ ] **Idempotent webhook handler:** every Stripe webhook must be idempotent. Same event ID arriving twice (which happens) cannot double-credit a user. Use a `processed_webhooks` table that records event IDs; check before processing.

```sql
create table public.processed_webhooks (
  event_id text primary key,
  event_type text not null,
  processed_at timestamptz not null default now()
);
```

- [ ] **Bid placement is atomic.** The "place bid" flow involves multiple writes (debit credits, insert queue row, insert bid audit row). Wrap in a Postgres function or transaction. If any step fails, all must roll back.
- [ ] **Outbid refund flow tested.** When a user is outbid: credits return, transaction logged as `outbid_refund`, balance verified. The refund must fire exactly once per outbid event, never zero or twice.
- [ ] **Failed payment paths:** Stripe Checkout cancelled, payment declined, network drop during purchase. None of these should grant credits. Test all three.
- [ ] **Add a "money log" admin view:** `/admin/money` shows, for the last 24 hours: total credits purchased, total bids placed, total refunds, expected platform revenue, expected venue revenue, expected staff kickbacks. Spot-check daily.

#### Acceptance criteria

- Replay the same Stripe webhook 5 times; user balance increases exactly once.
- Place a bid; verify credits debited, queue row exists, bid audit row exists. Force a failure mid-flow; verify nothing was committed.
- Get outbid; verify exactly one refund transaction.
- Reconcile any random user's balance; matches transactions sum.

### 3.2 Row-level security verification

RLS misconfiguration is the most likely production data leak. The `SPEC.md` defined policies; this sprint verifies them with tests.

#### Tasks

- [ ] **Write RLS smoke tests** as a script. For each table, attempt cross-user access as an unauthenticated client, as User A trying to read User B's data, and as Venue Owner A trying to read Venue B's revenue. Every cross-tenant attempt must fail.
- [ ] **Verify admin bypass works.** Otto and Zion's admin emails should be able to read everything. Test the admin policy explicitly.
- [ ] **Verify venue owners can only read their own venue's data.** Including queue, transactions, payouts, staff codes. Test with two test venues.
- [ ] **Verify the player auth model.** A player device authenticated to Venue A must not be able to read Venue B's queue.
- [ ] **Run `supabase db lint`** to catch missing RLS on any tables.

#### Acceptance criteria

- All RLS smoke tests pass.
- Manually log in as venue owner B, try to navigate to `/dashboard/payouts?venue=[venue-a-id]` — should redirect or 404, never show data.
- Hit the API directly with a curl request as User A trying to read User B's transactions — returns empty array, not the data.

### 3.3 Database backups & recovery

#### Tasks

- [ ] **Confirm Supabase daily backups are active** (Pro plan default — verify in dashboard).
- [ ] **Run a backup restore test.** Restore a backup to a separate Supabase project, confirm data is intact. Document the restore procedure as `OPS-restore.md`.
- [ ] **Add a manual export script** (`scripts/backup.ts`) that dumps the production DB to a local SQL file. Run weekly during pilot. This is belt-and-suspenders — Supabase backups are good, having a local copy is better.

#### Acceptance criteria

- Backup restore tested end-to-end at least once.
- `OPS-restore.md` exists and documents the procedure.

### 3.4 Sensitive data audit

#### Tasks

- [ ] **No PII in URLs.** Verify no route has `?email=`, `?phone=`, `?venue_id=`, etc. in query parameters. These leak in browser history, referrer headers, server logs.
- [ ] **No secrets in client bundles.** Run `next build` and grep the `.next/static` output for any string starting with `sk_`, `service_role`, or known secret prefixes. Should find zero hits.
- [ ] **Sanitize Sentry events.** Configure Sentry to scrub: emails, phone numbers, payment info from error reports. Use `beforeSend` hook.
- [ ] **GDPR-minimum:** add a footer link `/privacy` with a basic privacy policy (can be auto-generated by Termly or similar for now), a `/terms` page, and a cookie banner if any non-essential cookies are used. Plausible is cookie-free; avoid Google Analytics for this reason.

#### Acceptance criteria

- Grep of client bundle returns no secrets.
- Sentry test event with PII in the message shows the PII redacted in the dashboard.
- Privacy policy and terms exist at production URLs.

---

## 4. Sprint B — Reliability & error handling

**Goal:** When things fail (and they will), the system degrades gracefully. The customer never sees a stack trace. The venue's music never just stops mid-night without anyone knowing.

**Estimated time:** 1-1.5 days

### 4.1 Error boundaries & user-facing error UX

#### Tasks

- [ ] **Add React error boundaries** at three levels: global, route-group, and feature-component. Each shows a friendly message + a "try again" button + a Sentry-captured error ID for support.

```tsx
// apps/web/components/ErrorBoundary.tsx
// Catches render errors, shows "Something went wrong. We've been notified. [Try again]"
// Logs to Sentry with venueId + userId context.
```

- [ ] **Replace all unhandled error states with friendly messages.** Search the codebase for `throw new Error`, `JSON.parse` (which can throw), and uncaught promise rejections. Every one needs handling.
- [ ] **Empty states.** Every list view (queue, search results, transactions) needs an empty state that explains what to do, not "no data."
- [ ] **Network failure state.** If the customer's phone loses connection mid-bid, show a "reconnecting…" indicator and queue the action for retry. Do not lose the user's intent.
- [ ] **Build a `/status` page** that shows: API health, database connectivity, Stripe connectivity, latest deploy hash. Auto-updates every 30s. For internal use and as a "is it me or is it Jukey" page for venues.

#### Acceptance criteria

- Force a React render error in dev; the boundary catches and shows the friendly message.
- Pull the network cable mid-bid; the UI shows "reconnecting" and resumes when network returns.
- `/status` page loads and shows green ticks.

### 4.2 Player resilience

The in-venue player runs all night. It must self-heal.

#### Tasks

- [ ] **Auto-reconnect on network drop.** Supabase Realtime has built-in reconnect but verify it works after 60+ seconds of disconnection.
- [ ] **Auto-resume on page refresh.** If a bartender accidentally closes the tab, the player should reload to the same state from the database. The currently playing song should resume from approximately where it left off (perfect resume is hard; "next song" is acceptable fallback).
- [ ] **Heartbeat to database.** Player writes `last_heartbeat_at` to a `venue_player_status` table every 30 seconds. If no heartbeat for 90 seconds, mark venue as `player_offline`.

```sql
create table public.venue_player_status (
  venue_id uuid primary key references public.venues(id) on delete cascade,
  last_heartbeat_at timestamptz not null default now(),
  current_song_id uuid references public.queue(id),
  player_version text,
  network_status text default 'online'
);
```

- [ ] **Alert when player goes offline during operating hours.** If `last_heartbeat_at` is more than 2 minutes stale and the venue is within its `opening_hours`, send a WhatsApp/SMS to Otto. (Use a cron-like Supabase scheduled function or Vercel Cron.)
- [ ] **YouTube embed failure recovery.** If a YouTube video fails to play (region-blocked, removed, age-restricted), the player must: log the failure, mark the queue item as `skipped`, refund the customer, and play the next song. Do not freeze the player.
- [ ] **Audio output sanity check.** Player has a small "test sound" button in the bar dashboard for the venue owner to quickly verify audio routing works.

#### Acceptance criteria

- Kill the player's wifi for 90 seconds; player reconnects without intervention.
- Refresh the player tab mid-song; the next song plays correctly.
- Manually update `last_heartbeat_at` to be 5 minutes ago in DB; Otto receives an alert within 5 minutes.
- Queue a known-blocked YouTube video; player skips it cleanly and plays next.

### 4.3 Customer journey resilience

#### Tasks

- [ ] **Idempotent bid placement.** Same bid submitted twice (network retry from the client) must not double-debit.
- [ ] **Race condition: two customers bid €5 simultaneously.** Database transaction must determine a single winner. The loser sees a clear "someone outbid you in that exact moment — bid again?" message, not an error.
- [ ] **Stripe Checkout abandonment.** If a customer starts Checkout and closes the tab, no credit is granted. If they come back later via the original Checkout link, it should still work if not expired (Stripe handles this).
- [ ] **Insufficient credits flow.** When a customer tries to bid more than their balance: smooth path to top-up, not a hard error.

### 4.4 Logging & observability

#### Tasks

- [ ] **Structured logging.** All server-side code uses a JSON logger (e.g. Pino) with consistent fields: `level`, `msg`, `userId`, `venueId`, `requestId`, `timestamp`.
- [ ] **Request IDs.** Every API request gets a UUID, returned in `x-request-id` header. Errors shown to the user include the request ID for support.
- [ ] **Sentry integration:**
    - Frontend errors captured with user/venue context
    - Backend errors captured from API routes
    - Performance monitoring (slow API routes alerted)
    - Source maps uploaded for readable stack traces
- [ ] **Stripe Dashboard alerts** configured for: failed payments, disputes, high refund rates.
- [ ] **Supabase Dashboard alerts** configured for: connection pool saturation, slow queries, error rate spikes.

#### Acceptance criteria

- Trigger an error in production; appears in Sentry with full context within 30 seconds.
- Hit any API route; response has `x-request-id` header.
- Check `/admin/logs` (build if not exists) to query recent logs by user/venue.

---

## 5. Sprint C — Operations & venue support

**Goal:** Otto and Zion can run 5-10 venues without being engineers. Common operational tasks have UI. Common problems have documented fixes.

**Estimated time:** 1-1.5 days

### 5.1 Admin panel completeness

The admin panel was scaffolded in `SPEC.md §7 Flow 4`. This sprint completes the operational must-haves.

#### Tasks

- [ ] **Venue management:** create, edit, pause (temporarily disable), archive. Pause = stops accepting bids but doesn't delete data.
- [ ] **User management:**
    - Search by email or phone
    - View transaction history
    - Issue refund (with reason field, logged)
    - Ban a user (prevents future bids; rare but needed)
    - Reset balance (admin override with confirmation)
- [ ] **Queue management for any venue:**
    - View current queue
    - Skip any song (with refund to the customer)
    - Block any song from venue blocklist
    - Manually queue a song (for venue owner requests / testing)
- [ ] **Money operations:**
    - View daily revenue across all venues
    - View pending payouts
    - Trigger a payout manually if needed
    - Reconcile any venue's expected vs actual payout
- [ ] **Player operations:**
    - View all player statuses (online/offline)
    - Send a "restart" signal to a player (it refreshes its tab)
    - View last 100 songs played at any venue with timestamps
- [ ] **Pricing operations:**
    - Override base price for any venue
    - View pricing_audit log for any venue
    - Update learned_multiplier manually

### 5.2 Venue dashboard completeness

The venue dashboard was scaffolded in `SPEC.md §7 Flow 3`. Verify everything works and add the missing pieces.

#### Tasks

- [ ] **Real-time revenue widget on landing.** Today, this week, this month. Compares to last period. Mobile-friendly (most owners check on phone).
- [ ] **Payout history.** Date, amount, status, Stripe transfer ID.
- [ ] **Blocklist management.** Add, remove, view. Bulk actions.
- [ ] **Staff codes management.** Create, deactivate. View earnings per code.
- [ ] **Settings:**
    - Base price (within bounds set by admin)
    - Max bid cap
    - Opening hours (per day)
    - Pause requests (kill switch — useful during private events)
- [ ] **Notifications:** owner gets emailed weekly summary every Monday morning with last week's revenue. Includes the link to the dashboard.
- [ ] **Stripe Connect status.** Clear indicator of whether Connect is complete. Action button if onboarding is incomplete.

### 5.3 Operations runbook

A markdown doc, `OPS-runbook.md`, in the repo. The single source of truth for "if X happens, do Y."

#### Sections to include

- **Common customer complaints and how to handle them**
  - "I paid and my balance didn't update"
  - "Someone outbid me, I didn't get my refund"
  - "The song didn't play"
  - "I want a refund"
- **Common venue issues**
  - "The player went offline"
  - "Wifi is slow at the venue, what do we do"
  - "Owner wants to pause Jukey for a private event"
  - "Bartender lost their staff code"
- **Stripe Connect issues**
  - "Venue's Connect onboarding stuck"
  - "Payout failed"
  - "Venue wants to change their bank account"
- **Database emergencies**
  - "I need to fix a user's balance"
  - "I need to refund all of last night's bids at one venue"
  - "Backup restore procedure"
- **Deploy issues**
  - "How to roll back a bad deploy"
  - "How to put the site in maintenance mode"

Each section: symptoms, diagnostic steps, fix, follow-up.

### 5.4 QR code generation at scale

#### Tasks

- [ ] **Admin bulk QR generator:** input a venue, output a downloadable PDF containing 50 sticker QRs + 20 coaster QRs + 5 wall-poster QRs, all pointing to `jukey.music/v/[slug]`, all branded and print-ready (with crop marks if printing professionally).
- [ ] **Demo QR codes:** a separate "demo" QR that goes to `jukey.music/demo` (a landing page that shows the experience without an active venue), for use during pitches when a venue hasn't signed yet.
- [ ] **Print specifications:** generate at 300 DPI minimum, properly sized for the physical sticker dimensions (sticker = 60×60mm, coaster = 100mm circle, poster = A4).

### 5.5 Player kiosk-mode setup script

For each venue, the player needs to be set up on whatever device they're using.

#### Tasks

- [ ] **One-page setup guide** (PDF) for each player option:
    - Tablet (Android): which browser, kiosk mode setup, prevent sleep
    - Tablet (iPad): Safari Guided Access, prevent sleep, audio routing tips
    - Mac mini / laptop: Chrome kiosk, dock pinning, prevent sleep
- [ ] **Player URL with auth token.** Each venue gets a unique player URL with a long-lived token, so opening the URL = automatic login. No bartender ever enters credentials. URL stored in venue's record, regenerable from admin.

---

## 6. Sprint D — Performance, polish & launch

**Goal:** The product feels good. Not just functional — pleasant. Bar #1's owner is proud to show it off.

**Estimated time:** 1-1.5 days

### 6.1 Performance

#### Tasks

- [ ] **Lighthouse audit:** customer landing page (`/v/[slug]`) scores 90+ on mobile performance, 100 on accessibility, 100 on best practices. Marketing pages score 95+.
- [ ] **Time to interactive on `/v/[slug]`:** under 1.5s on a 4G connection.
- [ ] **Search response time:** under 500ms median for typical queries.
- [ ] **Realtime latency:** outbid notifications arrive within 1.5s of the outbidding bid landing.
- [ ] **Image optimization:** all venue and song thumbnails use Next.js `Image` component with proper sizing.
- [ ] **Bundle size:** customer route bundle under 200KB gzipped. Strip unused imports.
- [ ] **Database query performance:** queries hitting the queue table are indexed (already in spec § 4); verify with `EXPLAIN ANALYZE` on production-like data.

### 6.2 UX polish

These are the moments that make Jukey feel like a real product, not a side project.

#### Tasks

- [ ] **First-time customer experience:** the first time someone opens `/v/[slug]`, show a one-screen "how it works" overlay. Dismissable, never shown again (stored in localStorage). Keep it short — 3 sentences max.
- [ ] **The bid placement moment.** Add a satisfying haptic + visual feedback when a bid lands. Web Vibration API for haptic on supported devices, subtle animation on success. This is the dopamine hit that creates retention.
- [ ] **Queue visualization.** The customer should be able to see, at a glance: what's playing now (with progress bar), what's next 3 songs and at what bids, and where their own bid is in the queue. Their own bid highlighted in magenta.
- [ ] **Outbid notification UX.** Not a toast that disappears in 3 seconds. A persistent banner with the new top bid and a one-tap "bid €X to win" button. Optimized for the emotional moment.
- [ ] **Insufficient credits flow.** Smooth one-screen credit purchase, not a redirect odyssey. Include "your bid will be placed automatically after purchase" copy.
- [ ] **Receipt screen.** After every credit purchase, a clean confirmation: amount, new balance, transaction ID. Email receipt sent automatically.
- [ ] **Loading states everywhere.** No blank screens. Even 200ms of loading should show a skeleton or spinner.
- [ ] **Error messages in Portuguese (and English).** No raw error codes ever shown to users. Every error gets a human-readable message plus a "contact support" link with the request ID pre-filled.

### 6.3 Internationalization (Portuguese MVP)

#### Tasks

- [ ] **All customer-facing strings extracted to translation files** (next-intl, both `pt-PT.json` and `en.json` populated).
- [ ] **Geolocation-based default language.** If `request.geo.country === 'PT'`, default to Portuguese. Always show manual toggle.
- [ ] **Number and currency formatting** locale-aware (€1.50 in PT vs €1.50 in EN — same, but be careful with €1,50 vs €1.50 conventions if expanding).
- [ ] **Time formatting** locale-aware (24h in PT, 12h in EN).
- [ ] **Translate the friendly error messages** to PT.
- [ ] **Translate venue dashboard** to PT (priority — bar owners are PT speakers first).

### 6.4 Marketing site basics

The Lovable site is the marketing layer. This is the **product-side** marketing: SEO, link previews, share cards.

#### Tasks

- [ ] **Open Graph cards** for every public page. When `jukey.music/v/guilty-lisboa` is shared on WhatsApp, the preview shows the venue name, "Pick the next song at [Venue]" and the Jukey magenta accent.
- [ ] **Favicon, Apple touch icon, PWA manifest** properly configured.
- [ ] **PWA "Add to Home Screen" prompt** when a customer visits the same venue 3+ times. Soft prompt, dismissable.
- [ ] **Page titles SEO-correct:** include "Jukey" and the venue name, max 60 chars.

### 6.5 Soft launch readiness

#### Tasks

- [ ] **Pre-launch checklist runbook:** a checklist Otto runs through before declaring "production-ready":
    - All Sprint A-C smoke tests passing
    - Lighthouse scores meet targets
    - Sentry error rate under 0.5% over a 24-hour observation window
    - At least 1 hour of synthetic load testing completed without incident
    - Backup restore tested
    - WhatsApp Business auto-replies configured and tested
    - Friends-and-family test session completed (5+ test users running through the full flow)
- [ ] **Synthetic load test:** a script that simulates 20 concurrent customers placing bids at the same venue. Verify no race conditions, no DB connection pool exhaustion, no realtime channel drops.

```bash
# Add to package.json: "test:load": "tsx scripts/load-test.ts"
# Run before declaring production-ready.
```

- [ ] **Final friends-and-family test.** 5 people on 5 phones, one shared venue, 30 minutes of real-world bidding. Bug bash. Fix anything that surfaces.

---

## 7. Cross-cutting requirements

These apply across all sprints and must be true by Sprint D completion.

### 7.1 Testing requirements

- [ ] Unit tests for `pricing.ts` cover all multiplier edge cases (already in `SPEC.md` — verify still passing).
- [ ] Unit tests for the bid placement logic (including outbid flow).
- [ ] Integration test for Stripe webhook handler (using Stripe CLI fixture events).
- [ ] E2E test for the customer happy path (Playwright): scan → buy credits → search → bid → win → song plays. Runs against staging.

### 7.2 Code hygiene

- [ ] TypeScript strict mode on. `any` only in interop layers with external libs.
- [ ] ESLint + Prettier passing on every PR.
- [ ] No `console.log` in production code (replaced with structured logger).
- [ ] All API routes validated with Zod at the boundary.
- [ ] All database writes use the typed Supabase client, not raw SQL strings (except migrations).

### 7.3 Deployment

- [ ] Vercel preview deploys on every PR.
- [ ] Production deploys triggered by merging to `main`.
- [ ] Database migrations applied through `supabase db push` against production, ideally before the code deploy that needs them.
- [ ] Zero-downtime deploys (Vercel handles automatically).
- [ ] Rollback procedure documented in `OPS-runbook.md` (Vercel: revert to previous deploy in dashboard).

### 7.4 Documentation

By end of Sprint D, the repo should contain:

- `README.md` — setup, local dev, deploy
- `SPEC.md` — original build spec (existing)
- `SPEC-PROD.md` — this document
- `OPS-runbook.md` — operations playbook (Sprint C)
- `OPS-restore.md` — backup restore procedure (Sprint A)
- `OPS-onboarding.md` — how to onboard a new venue end-to-end (Sprint C)

---

## 8. Definition of done (production-ready)

Jukey is **production-ready** when ALL of these are true:

1. **Money:** Reconciliation script run on 10 test users shows zero drift between expected and actual balance.
2. **Auth:** RLS smoke test passes 100%. Cross-tenant access attempts all denied.
3. **Reliability:** Player auto-recovers from 90-second network outage. Heartbeat alert fires within 5 minutes of player going offline.
4. **Operations:** Otto can refund any customer, skip any song, pause any venue, and trigger any payout — all from the admin panel, without code changes.
5. **Performance:** Lighthouse mobile performance ≥90, time-to-interactive ≤1.5s on 4G.
6. **UX:** Friends-and-family test session of 5+ users produces no bugs the testers couldn't recover from.
7. **Observability:** Errors caught in Sentry within 30s, every API request has a request ID, structured logs queryable.
8. **Documentation:** Runbook exists, restore procedure tested.
9. **Stripe:** Live mode active, webhook signature verification working, refund flow tested with a real €1 payment.
10. **Backups:** At least one backup restore tested end-to-end.

If any of these are not true, the answer to "are we ready to launch?" is no — even if everything *feels* good.

---

## 9. What's still out of scope (don't build this)

To prevent scope creep during production hardening:

- Native mobile apps (still PWA-only)
- Push notifications (email/SMS for outbids continues for now)
- Multi-language beyond PT + EN
- A/B testing framework
- Custom branding per venue
- Customer accounts / profile pages beyond the bare minimum
- Social features (leaderboards, song-gifting, friends)
- Detailed analytics for venues (beyond revenue + plays)
- Anything that touches the music source layer (Soundtrack migration is its own sprint, after pilot)
- Mobile apps for venue owners
- Voice search
- Lyrics display

If any of these become genuinely critical, they get their own sprint after launch.

---

## 10. The "one more thing" production launch checklist

Final sanity check before Otto walks into venue #1's setup:

- [ ] All Sprint A-D acceptance criteria met
- [ ] `OPS-runbook.md` printed and in the kit bag
- [ ] Otto and Zion have admin credentials on their phones
- [ ] Otto's phone has push notifications working for Sentry and WhatsApp
- [ ] Stripe live mode confirmed; a real €1 test transaction succeeded and was refunded
- [ ] At least one demo venue exists in production with sample data for showing to bar owners
- [ ] Backup taken within last 24 hours, verified intact
- [ ] Production deploy stable for 48 hours minimum with no Sentry alerts above warning level
- [ ] Friends-and-family test completed within last 72 hours
- [ ] WhatsApp Business auto-reply working
- [ ] One sober person other than Otto knows the admin password and where the runbook is (in case of emergency)

When all 11 boxes are ticked, hand the kit bag to Otto, send him to Bairro Alto, and watch.

---

**End of spec. Next message to Claude Code:** *"Read SPEC-PROD.md. Start Sprint A. Stop after Sprint A completion and verify acceptance criteria with me before continuing."*
