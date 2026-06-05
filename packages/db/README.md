# Database

Postgres schema for Jukey, applied via Supabase migrations.

## Files

- `migrations/0001_init.sql` — initial schema from SPEC §4 (profiles, venues, queue, bids, transactions, payouts, pricing audit, RLS).

## Apply locally

```bash
# from repo root
supabase start
supabase db reset       # applies migrations in order
```

## Apply to remote Supabase project

```bash
supabase link --project-ref <ref>
supabase db push
```

## Regenerate TypeScript types

```bash
supabase gen types typescript --linked > apps/web/types/database.ts
```
