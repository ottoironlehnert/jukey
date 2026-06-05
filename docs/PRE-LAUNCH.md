# Pre-launch checklist

The single yes/no list Otto runs through before pointing the first real customer at a real venue. If any answer is "no," do not launch.

Last reviewed: 2026-06-05.

---

## Verified yes/no

### Infrastructure

- [ ] Supabase production project is on Pro plan, daily backups confirmed at
      Settings → Add-ons.
- [ ] At least one backup restore tested end-to-end per
      [OPS-restore.md](./OPS-restore.md). Date logged.
- [ ] Stripe is in **Live** mode. Test card no longer accepted on the live
      checkout endpoint (verify with `4242 4242 4242 4242` — should fail).
- [ ] Live Stripe webhook endpoint registered at
      `https://jukey.music/api/webhooks/stripe`, listening for at least
      `checkout.session.completed`, `payment_intent.payment_failed`,
      `charge.refunded`, `account.updated`, `transfer.failed`, `payout.paid`.
      Signing secret stored in Vercel production env as
      `STRIPE_WEBHOOK_SECRET`.
- [ ] `jukey.music` and `www.jukey.music` resolve via HTTPS to Vercel.
- [ ] Player on a real device (Mac mini / Android tablet / iPad) per
      [OPS-onboarding.md](./OPS-onboarding.md). Kiosk mode + sleep
      prevention configured.

### Money flow

- [ ] `pnpm rls:check` against production → 22 / 22 passing.
- [ ] One real €1 Stripe payment made on the production wallet flow;
      credits granted; then refunded via Stripe Dashboard. Receipt screen
      visible to the customer.
- [ ] `/admin/money` shows the test purchase and the refund.
- [ ] Two test users bid concurrently on the same song; one wins, the loser
      gets a full `outbid_refund` transaction; `/admin/users` reconcile on
      both shows zero drift.

### Reliability

- [ ] `/api/status` returns 200 with all three checks green
      (`database`, `stripe`, `youtube`).
- [ ] Player heartbeat alert: manually set `last_heartbeat_at` on the
      `venue_player_status` row to 5 minutes ago via Supabase Studio.
      Within 1 minute (`* * * * *` cron cadence) a `player_offline`-tagged
      Sentry event appears, and a push notification lands on Otto's phone.
- [ ] Force a React error in dev (`throw new Error('test')` in any client
      component); the error boundary renders the friendly screen with a
      request-id; the captured event appears in Sentry.
- [ ] `x-request-id` header present on every API response (one curl is
      enough to verify).

### Operations

- [ ] Otto and Zion both have admin credentials, mobile Sentry app
      installed and authenticated, push notifications enabled.
- [ ] `docs/OPS-runbook.md` printed and in the kit bag (or PDF on phone).
- [ ] `docs/OPS-onboarding.md` reviewed for the first venue's specific
      device choice. Kiosk steps tested.
- [ ] `docs/pilot-night.md` T-24h checklist completed for the first venue.
- [ ] At least 1 sober person other than Otto knows the admin password and
      the runbook location.

### Soft launch

- [ ] Friends-and-family test completed within the last 72 hours: 5+ users
      on 5+ phones, 30+ minutes of real bidding at the pilot venue, no
      Sentry errors above warning level.
- [ ] `pnpm load-test --users=20 --bids-per-user=3 --venue-slug=<slug>`
      against the production endpoint passes with zero drift.
- [ ] Sentry error rate over the last 24h is under 0.5%.
- [ ] Vercel deploy is stable (no rollbacks) for 48h.

### Communications

- [ ] `hello@jukey.music` and `otto@jukey.music` working.
- [ ] WhatsApp Business account live with Lisbon `+351` number.
- [ ] Auto-reply set: "We've got your message. Real human responds within
      an hour during opening hours."
- [ ] Pilot venue's owner has the WhatsApp number saved as a contact.
- [ ] Otto's phone has push enabled for: Sentry, Stripe, WhatsApp Business.

---

## Final go/no-go

If all boxes above are ticked, hand the kit bag to Otto, head to the venue,
follow `docs/pilot-night.md`.

If any are unticked, fix the unticked items before launch. There's nothing
on this list that's optional.
