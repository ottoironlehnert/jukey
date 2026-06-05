# RLS / DB tests

`rls.test.sql` exercises the row-level-security policies from `migrations/0001_init.sql`.

## Run

```bash
supabase start     # starts the local Postgres
supabase test db   # discovers and runs supabase/tests/*.sql
```

`supabase test db` boots a clean DB, applies all migrations, then runs each
test file inside a transaction it rolls back at the end. Each `*.test.sql`
file uses pgTAP — see https://pgtap.org/.

## Adding tests

- Drop a new `<name>.test.sql` next to this README.
- Start with `create extension if not exists pgtap with schema extensions;`
  and `select plan(<N>);`
- Switch auth context with the `_login_as(uuid)` helper defined in
  `rls.test.sql` (or redefine it locally if you want isolation).
- End with `select * from finish(); rollback;`
