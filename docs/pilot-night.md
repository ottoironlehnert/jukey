# Pilot night runbook

The night the first paying customer scans a QR is the bar that matters. Treat the first
two or three pilot nights as supervised launches — one of you on-site or on-call the whole
shift, ready to mute the music and refund the room if things go sideways.

## Pre-flight (T−24h)

Sign-off checklist — every box must be checked before the bar opens.

### Account state
- [ ] Pilot venue is created in `/admin/venues` with `is_active=true` and `is_pilot=true`.
- [ ] Owner has claimed the venue via `/dashboard/join?code=...` and can see the dashboard.
- [ ] Owner has gone through Stripe Connect Express onboarding to "Connected" status (pilot
      venues won't take payouts during pilot, but we want the plumbing tested before we charge
      anyone).
- [ ] Admin email allowlist (`ADMIN_EMAILS`) includes the on-call person.

### Content state
- [ ] Owner has filled in `/dashboard/settings` — base price, max bid, hours.
- [ ] Blocklist seeded with whatever the owner does NOT want played (typical: explicit
      Christmas, the previous owner's ex's band, anything they've vetoed in conversation).
- [ ] At least 3 staff codes created if the venue uses them.

### Physical state
- [ ] QR sheet printed from `/admin/qr/<venueId>` and table-tented. One QR per table.
      Visible from sitting position. Test scanning with at least two different phones.
- [ ] Player display set up (`/v/<slug>` for now, or the dedicated player app once Sprint 6
      ships) on the bar's TV/monitor, brightness sane, audio output verified.
- [ ] Bar Wi-Fi password printed somewhere reachable for customers who don't want to use
      mobile data.

### Safety net
- [ ] Stripe live mode enabled, webhook receiving (verify a test `checkout.session.completed`
      in the Stripe dashboard within the last 24h).
- [ ] Sentry has at least one production event from any source — confirms it's wired.
- [ ] On-call person has admin laptop + phone with the dashboard already logged in.
- [ ] Backup: USB stick with the bar's normal playlist, in case we need to pull the plug.

## Day of

### Open
1. Owner publishes the QR (puts the table tents out).
2. On-call: open `/admin` in one tab, `/admin/users` in another, Stripe dashboard in a third,
   Supabase logs in a fourth.
3. First-customer watch: when you see the first `bid_spend` in `/admin`, take a screenshot,
   wait 10 seconds, confirm the queue row exists, confirm the player started/queued the song.

### During the shift
- **Every 15 minutes**: glance at `/admin`. Spot-check for anomalies in transaction counts.
- **Every hour**: refresh Sentry. Triage anything new.
- **When something stalls**: the player app (Sprint 6) auto-skips silent failures, but for
  this pilot the on-call person is the player. If a queued song fails to play within 30s of
  the previous track ending: skip it from the dashboard (Sprint 6 will automate), refund the
  customer via `/admin/users`.
- **When a customer complains**: refund first, debug later. The refund form on `/admin/users`
  takes a free-text reason — log enough to understand what happened.

### Close
- [ ] Final song plays out.
- [ ] Take a screenshot of `/admin` end-of-night numbers.
- [ ] Note any blocked artists/songs added by staff during the night.
- [ ] Owner closes the venue (or we toggle `is_active=false` on the admin side) so the QRs
      don't accept bids overnight.

## Post-night (next morning, before 11am)

15-minute review with the owner over coffee. Walk through:

1. **Numbers**: gross revenue, bids placed, unique customers, songs played vs. queued vs.
   refunded. Read straight off `/admin` for the venue.
2. **Pricing**: was the floor too low at peak? Adjust the `learned_multiplier` on
   `/admin/pricing` or guide the owner to raise `base_price_cents` on `/dashboard/settings`.
3. **Music quality**: any songs the staff/owner regretted? Add them to the blocklist for
   future nights.
4. **Friction points**: anything customers struggled with (especially around payments)?
   Note in a separate doc — feeds the backlog.
5. **Anything broken**: cross-check Sentry events against your memory of the night.

## Failure modes & responses

| Symptom | First response | Where to look |
|---|---|---|
| Customer says "took my money, song didn't play" | Refund immediately via `/admin/users` | `transactions` table |
| Queue not updating live | Hard-refresh the player. If still broken, ALTER PUBLICATION supabase_realtime ADD TABLE public.queue | Supabase Realtime tab |
| Bids never debit credits | Service role key is wrong / RLS bug | Vercel env vars + Supabase function logs |
| Stripe webhook 4xx storm | Webhook secret mismatch — Stripe is retrying. Rotate secret, update Vercel | Stripe dashboard → webhooks |
| Player auto-plays explicit content owner hates | Block the artist or song from `/dashboard/blocklist` | takes effect on the *next* search; doesn't pull the current queue |
| Customer claims they were charged twice | Stripe payment_intent_id is the idempotency key — search `/admin/users` for two `credit_purchase` with the same PI ID | should be impossible because of `grant_credits` idempotency check |

## When to abort the pilot

Pull the plug, restore the bar's regular music, and post-mortem if any of:

- More than one customer per hour gets charged for a song that doesn't play.
- Stripe webhook is failing > 5% for over 15 minutes.
- The bar's actual revenue dropped meaningfully vs. their normal Friday baseline (customers
  bidding to play crap and walking out).
- Owner asks you to.
