# Backup & restore runbook

Last reviewed: 2026-05-22. Pilot phase.

Two complementary mechanisms protect the production database:

1. **Supabase Cloud automatic daily backups** (Pro plan and above) — point-in-time
   recovery for the last 7 days, plus daily snapshots kept for 30 days.
2. **Manual SQL exports** via `pnpm backup` — schema + data dump written locally.
   Run weekly during pilot and before any risky migration.

If anything is unclear, read [Supabase's backup docs](https://supabase.com/docs/guides/platform/backups) and update this file.

---

## Backups

### Automatic (Supabase Cloud)

Confirm enabled:
- https://supabase.com/dashboard/project/annpmxfwwzbmrwsmrabq/settings/addons
- Pro plan must be active. The Backups section should show "Daily backups
  scheduled" with a list of recent snapshots.

If the project is on Free, **backups are not taken**. Upgrade before pilot
launch. We test restore once per quarter regardless of plan.

### Manual (this repo)

```bash
pnpm backup                       # writes backups/<timestamp>.sql + .data.sql
pnpm backup ./my-snap.sql         # custom path
```

This produces two files:
- `<name>.sql` — schema (DDL only)
- `<name>.data.sql` — data (INSERT statements)

Keep these somewhere outside the repo. Suggested: encrypted disk + a single
copy on an external drive in the office.

---

## Restore — when, how

### When to restore

| Scenario | Action |
|---|---|
| A bad migration corrupted data on production | Restore the most recent backup taken *before* the migration to a separate Supabase project, validate, then swap connection strings. |
| Catastrophic data loss (DB wiped, dropped table) | Restore from the most recent Supabase automatic snapshot to a new project, point env vars at the new URL/keys, redeploy. |
| One user's data needs to be recovered | Run `pnpm backup`, extract the relevant rows from the dump, INSERT into prod with the service role client. Do not full-restore for single-row recovery. |
| Suspected compromise of service-role key | Rotate the key first (Supabase dashboard → Settings → API → reset). Only restore data if there's evidence of malicious writes. |

### How to restore — Supabase Cloud automatic snapshot

1. Open https://supabase.com/dashboard/project/annpmxfwwzbmrwsmrabq/settings/addons.
2. Open the Backups section.
3. Click the snapshot you want and choose **Restore to a new project**.
   Supabase will not let you restore in place — always to a new project.
4. Wait for the new project to provision (~3-5 min).
5. Update Vercel production env vars to point at the new project URL and
   anon/service keys. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
   `SUPABASE_SERVICE_ROLE_KEY`.
6. Regenerate types: `npx supabase link --project-ref <new-ref>` then
   `npx supabase gen types typescript --linked > apps/web/types/database.ts`.
7. Re-enable Realtime on the queue table on the new project:
   ```sql
   alter publication supabase_realtime add table public.queue;
   ```
8. Re-configure Stripe webhook endpoint URL if the domain changed, or rebind
   the existing live webhook to the new Vercel deployment.
9. Smoke-test the customer flow end-to-end before announcing.

### How to restore — manual SQL dump

For a manual dump produced by `pnpm backup`:

1. Create a new Supabase project (or wipe an existing scratch one).
2. `npx supabase link --project-ref <ref>`.
3. Apply schema:
   ```bash
   psql "postgresql://postgres.<ref>:<password>@aws-0-eu-central-1.pooler.supabase.com:6543/postgres" \
     -f backups/<timestamp>.sql
   ```
4. Apply data:
   ```bash
   psql "<same-connection-string>" -f backups/<timestamp>.data.sql
   ```
5. Same Realtime + env + smoke-test steps as above.

`psql` is available on most dev machines via the official Postgres installer.
On Windows: `winget install PostgreSQL.PostgreSQL` puts `psql` on PATH.

---

## Testing the restore

We test restore quarterly. The drill:

1. Pick a Supabase snapshot (automatic) OR a recent `pnpm backup` dump (manual).
2. Restore to a **separate** project (`jukey-restore-test`).
3. Run `pnpm rls:check` against the restored project — every assertion should pass.
4. Run a synthetic bid through the customer flow (works locally — point dev
   `.env.local` at the restore project temporarily, then revert).
5. Document any drift in this file. Update procedure if the restored data
   didn't behave as expected.
6. Delete the test project once verified.

Record each test in `docs/restore-tests.md` with date, restorer, and outcome.

---

## Pre-flight: before any risky migration

If a migration adds or alters columns on a table with data:

1. `pnpm backup` — full dump first.
2. Test the migration against a fresh restore (test project) before pushing.
3. Push to production *outside* operating hours (use `opening_hours` per
   venue to find a safe window — typically Mon-Wed afternoons).
4. Have the rollback migration written and tested before applying.
