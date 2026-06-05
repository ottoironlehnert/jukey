# Production deploy

Order matters — do these top-to-bottom the first time. Each step is idempotent on re-run.

## 1. Supabase project (prod)

1. Create a project at https://app.supabase.com. Choose the EU region (Frankfurt) for Lisbon
   pilot — lower latency for realtime.
2. From the project dashboard grab:
   - `Project URL` → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon` key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role` key → `SUPABASE_SERVICE_ROLE_KEY` (server-only; treat like a password)
3. Link the CLI locally and push migrations:
   ```bash
   supabase login
   supabase link --project-ref <ref>
   supabase db push
   ```
4. Enable Realtime on the `queue` table. From the Supabase SQL editor:
   ```sql
   alter publication supabase_realtime add table public.queue;
   ```
   If you ever rebuild the project, repeat this step — it's not in our migrations because the
   `supabase_realtime` publication is managed by Supabase Cloud.
5. Generate fresh TS types:
   ```bash
   supabase gen types typescript --linked > apps/web/types/database.ts
   git diff apps/web/types/database.ts   # sanity check
   ```

## 2. Stripe (live mode)

1. Activate your Stripe account (real entity, bank account verified) and switch to **Live**.
2. Create a webhook endpoint at https://dashboard.stripe.com/webhooks pointing to
   `https://<your-domain>/api/webhooks/stripe`. Listen for at minimum:
   - `checkout.session.completed`
   - `checkout.session.expired`
   - `payment_intent.payment_failed`
   - `charge.refunded`
3. Copy the signing secret → `STRIPE_WEBHOOK_SECRET`.
4. Copy the **Live** publishable + secret keys:
   - `pk_live_...` → `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`
   - `sk_live_...` → `STRIPE_SECRET_KEY`
5. **Connect**: enable Stripe Connect Express in your Stripe dashboard → Settings → Connect
   → Onboarding. Set:
   - Brand name: Jukey
   - Account type: Express
   - Default country: PT
   - Capabilities: `card_payments`, `transfers`

## 3. YouTube Data API

1. Google Cloud Console → create a project → enable **YouTube Data API v3**.
2. Create an API key, restrict it to the YouTube Data API and to your Vercel domain origin.
3. → `YOUTUBE_API_KEY`.

The free tier is 10,000 quota units per day. A search costs 100, a video lookup costs 1 per ID.
A search-with-20-results = ~120 units. Budget ~80 searches/day on free tier — sufficient for one
or two pilot venues. Bump to a paid quota before scaling.

## 4. Sentry

1. Create a Next.js project at https://sentry.io.
2. Grab DSN + auth token + org/project slugs:
   - DSN → `NEXT_PUBLIC_SENTRY_DSN`
   - org slug → `SENTRY_ORG`
   - project slug → `SENTRY_PROJECT`
   - auth token (with `project:releases` scope) → `SENTRY_AUTH_TOKEN`

When the DSN is unset everywhere stays silent — Sentry is opt-in.

## 5. Vercel

1. Import the GitHub repo at https://vercel.com/new.
2. Framework: Next.js. Root directory: `apps/web`. Build command override:
   ```
   cd ../.. && pnpm install --frozen-lockfile && pnpm --filter web build
   ```
3. Install command override:
   ```
   pnpm install --frozen-lockfile
   ```
4. Output directory: `.next` (default).
5. Set env vars (Production scope):

   | Var | Value |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | step 1 |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | step 1 |
   | `SUPABASE_SERVICE_ROLE_KEY` | step 1 |
   | `STRIPE_SECRET_KEY` | step 2 |
   | `STRIPE_WEBHOOK_SECRET` | step 2 |
   | `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | step 2 |
   | `YOUTUBE_API_KEY` | step 3 |
   | `NEXT_PUBLIC_SENTRY_DSN` | step 4 |
   | `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN` | step 4 |
   | `NEXT_PUBLIC_APP_URL` | `https://<your-vercel-domain>` |
   | `ADMIN_EMAILS` | comma-separated allowlist for `/admin` |

6. Deploy. First build pushes Sentry source-maps automatically (if `SENTRY_AUTH_TOKEN` is
   present).

## 6. Post-deploy smoke test

Run through these as a real user against production:

1. Hit `/` — landing renders, nav works.
2. Hit `/how-it-works`, `/for-bars` — render.
3. Sign in via magic link on `/auth/magic-link`. Inbucket equivalent in prod is your real
   email inbox. Confirm the trigger created a `profiles` row.
4. As an `ADMIN_EMAILS` user, hit `/admin/venues` — create a pilot venue.
5. Note the join code. Open it in an incognito window:
   `https://<domain>/dashboard/join?code=<JOIN_CODE>` → owner signup → claim. Confirm the
   `venue_users` row exists.
6. Switch to the owner account → `/dashboard` → settings → set base price + hours → save.
7. As a customer (third browser): scan the QR (or hit the URL) → search for a song → bid €1
   (test mode card `4242 4242 4242 4242`). Confirm a queue row appears + `bid_spend` transaction.
8. Place a higher bid from a fourth window → confirm `outbid_refund` to the first customer.
9. `/admin` shows the GMV. `/admin/payouts` preview shows the breakdown.
10. Sentry: trigger a known error (e.g. hit `/api/bids` with no body); confirm the event lands
    in Sentry within a minute.

## Rollback

- Bad release on Vercel: instant rollback via the deployment dropdown.
- Bad migration: every migration in `packages/db/migrations/` is `IF NOT EXISTS`-tolerant for
  DDL but irreversible for data changes. Maintain a separate `down.sql` for any migration that
  touches data.
- Stripe webhook misfires: temporarily disable the endpoint in the Stripe dashboard while
  you investigate. Stripe retries for 3 days, so events won't be lost.
