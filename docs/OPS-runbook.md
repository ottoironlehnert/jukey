# Jukey operations runbook

Last reviewed: 2026-06-05. Pilot phase.

Single source of truth for "if X happens, do Y." Every section follows the
same structure:

- **Symptom** — what someone reports
- **Diagnose** — first 30 seconds of investigation
- **Fix** — the action
- **Follow-up** — verification + any data cleanup

Print this and put it in the kit bag. The dashboard URLs assume production
domain — swap for `localhost:3000` in dev.

---

## Customer complaints

### "I paid and my balance didn't update"

**Diagnose**
- Open `/admin/users?q=<their_email>` → click **Open**.
- Read the **Balance** vs the **Recent transactions**.
- Click **Reconcile balance** — confirms whether sum-of-transactions matches the displayed balance.

**Fix**
- If reconcile shows drift: there's a real bug. Take a screenshot, then issue a manual refund covering what they paid.
- If reconcile is clean but no `credit_purchase` row exists: the Stripe webhook didn't fire. Check the Stripe Dashboard → Webhooks → Events for their `checkout.session.completed`. If the event is there but our endpoint 500'd, resend it from Stripe. If the event isn't there, the payment never succeeded — refund will arrive via Stripe.
- If `credit_purchase` row exists but balance is wrong: the most likely cause is a duplicate webhook somehow bypassing idempotency. Manually issue an `admin_refund` for the missing amount via `/admin/users` and capture the case in Sentry for follow-up.

**Follow-up**
- Email the customer confirming the new balance and the transaction ID.

### "Someone outbid me, I didn't get my refund"

**Diagnose**
- `/admin/users?q=<email>` → look for an `outbid_refund` row in the last hour for the song they mentioned.
- Cross-check `/admin/queue?venueId=<X>` → "Recently finished" — was the song actually outbid?

**Fix**
- If the queue shows their song was outbid but no `outbid_refund` exists: this is a `place_bid` SQL bug. Manually refund the bid amount via `/admin/users`, capture in Sentry, escalate.
- If the song wasn't outbid (it played out naturally), the customer misread. Explain politely + show them the played row.

### "The song didn't play"

**Diagnose**
- `/admin/queue?venueId=<slug>` → search the history for their email + song.
- Check the status:
  - `played` → it played. They missed it or the audio routing was off.
  - `skipped` → admin or YouTube-error skip. Look at the transaction's `metadata.reason`.
  - `queued` and stale → player is offline or stuck.

**Fix**
- `played` but they missed it → no refund warranted. Apologise, explain.
- `skipped` due to YouTube failure → there's already an `admin_refund` from the auto-skip path. Confirm and message them.
- `queued` and stale → check `/admin/players` heartbeat. If venue is offline, contact venue owner.

### "I want a refund (general)"

- Use `/admin/users` → **Refund** form. Always fill in a reason.
- Stripe refunds for credit purchases: do these via Stripe Dashboard directly (Stripe → Payments → find the payment → Refund). Then issue an `admin_refund` on Jukey with negative amount? No — Stripe refund returns cash; Jukey credits stay separate. Coordinate manually.

---

## Venue issues

### "The player went offline"

**Diagnose**
- `/admin/players` → check the venue's row. Anything red is offline > 10 min.
- Open `/api/status` to confirm our side is healthy (database + Stripe green).
- WhatsApp the venue: "Is the TV / tablet showing the Jukey player or did it switch tabs / sleep?"

**Fix**
- Most common cause: bar wifi flaked. Player auto-reconnects when network returns. Confirm via fresh heartbeat in 1-2 min.
- Second most common: device went to sleep. Tell the venue to wake the device, the player tab is still loaded.
- If the device crashed / power outage: bartender re-opens the URL. Token cookie is HTTPOnly with 1y expiry — they shouldn't need to re-pair. If they do, generate a fresh token at `/admin/players?venueId=<id>` and tell them to paste it at `/<slug>/setup`.

**Follow-up**
- Once heartbeat is green again, place a synthetic bid (€0.50) from your phone to verify end-to-end. Refund yourself via `/admin/users`.

### "Wifi is slow at the venue"

**Diagnose**
- Have venue speedtest. Jukey needs ~1 Mbit/s for stable YouTube playback.

**Fix**
- If sustained < 1 Mbit: not Jukey's problem to solve. Suggest moving the player to a different network (4G hotspot, ethernet to the bar's modem).
- If intermittent: the offline banner + auto-reconnect already handle this gracefully; nothing to fix code-side.

### "Owner wants to pause Jukey for a private event"

- `/admin/venues` → find the venue → click **Pause**. `is_active` flips to false.
- Customers visiting `/v/<slug>` get a 404. The player tab on the TV shows "Bid to play next" indefinitely (no bids will land).
- When the private event ends, click **Re-open** to flip back.

### "Bartender lost their staff code"

- `/dashboard/staff` (venue dashboard, the owner does this themselves) shows all codes.
- If the owner can't access: as admin, open Supabase Studio → `staff_codes` table → filter by venue_id → read the code.

---

## Stripe Connect issues

### "Venue's Connect onboarding is stuck"

**Diagnose**
- `/dashboard/payouts` (owner-facing) shows the current Connect status.
- If status is "Onboarding pending", owner clicks **Finish onboarding** — Stripe link → fill in missing fields.
- Common missing fields: business address proof, beneficial owner SSN/equivalent, bank account verification.

**Fix**
- Walk the owner through whichever Stripe screen they're stuck on. We can't bypass — Stripe needs the KYC data.

### "Payout failed"

**Diagnose**
- `/admin/payouts` → find the failed row → look at `stripe_transfer_id`.
- Open Stripe Dashboard → Connect → Transfers → find that transfer.

**Fix**
- If the venue's bank account is wrong / closed: ask them to fix in their Stripe Express dashboard. Retry the transfer manually from Stripe once their account is updated.
- If the transfer succeeded in Stripe but `/admin/payouts` still says "pending": click **Mark paid** and paste the `tr_...` ID.

### "Venue wants to change their bank account"

- They do this themselves via the Stripe Express dashboard. The link is on the venue's `/dashboard/payouts` page — **Update Stripe details** button. We don't touch their banking info.

---

## Database emergencies

### "I need to fix a user's balance"

- Use `/admin/users` → **Refund** with a reason. This issues an `admin_refund` transaction (positive amount = adds credits).
- Negative-amount adjustments aren't supported via UI by design (prevents fat-fingers). For deductions, use Supabase Studio + insert a `transactions` row with negative `amount_cents` AND update `profiles.credit_balance_cents` manually. Always pair the two writes; reconcile after.

### "I need to refund all of last night's bids at one venue"

- This is a catastrophic event (e.g. the player was broken all night). Get explicit sign-off from Otto first.
- Open Supabase Studio. SQL:
  ```sql
  -- Dry run first
  select id, user_id, current_bid_cents
    from public.queue
   where venue_id = '<id>'
     and status in ('queued', 'playing', 'played')
     and started_playing_at >= '<yesterday-evening>'
     and started_playing_at <  '<this-morning>';

  -- Then bulk-refund via admin_skip_queue per row.
  ```
- Use the `/admin/queue?venueId=` page to do this row-by-row for traceability. Each skip writes an `admin_refund` and credits the user.

### "Backup restore procedure"

See [OPS-restore.md](./OPS-restore.md).

---

## Deploy issues

### "How to roll back a bad deploy"

- Vercel Dashboard → Project → Deployments → find the previous green build → **⋮ → Promote to Production**.
- Database migrations are NOT rolled back automatically. If the rollback skipped a migration that was applied: the previous code still works (we only add columns/functions, never remove). If you must roll back a migration: write a down-migration and push manually.

### "How to put the site in maintenance mode"

- Soft maintenance: pause every active venue via `/admin/venues`. Customers visiting `/v/<slug>` get 404. Marketing site stays live.
- Hard maintenance: deploy a branch that returns 503 from `middleware.ts`. Faster to roll back than to write fresh code under pressure.

### "Stripe webhook is failing on retry storm"

**Diagnose**
- Stripe Dashboard → Webhooks → check the endpoint's recent deliveries.
- Most common cause: webhook secret mismatch (rotated locally but not in Vercel env).

**Fix**
- Update `STRIPE_WEBHOOK_SECRET` in Vercel production env → redeploy → Stripe will retry automatically for 3 days.

---

## Sentry alerts

The Sentry mobile app should be configured to push for:
- Any event tagged `player_offline` (Sprint B cron emits these)
- Any 5xx in API routes
- Any event matching `boundary: global` (root-level render errors)

To configure: Sentry Project Settings → Alerts → "Create alert" → "Issues" → filter by tag → channel: mobile push.

---

## Escalation

If a step in this runbook doesn't fix the problem:

1. Check Sentry for related events: https://sentry.io
2. Check Supabase logs: project → Logs → Postgres / Edge / Auth
3. Check Vercel logs: project → Logs → filter by route
4. Capture the request_id from the user-facing error (returned in the
   `x-request-id` header + the error UI's "ref:" line) and grep our logs.
5. If still stuck, ping Otto on WhatsApp.
