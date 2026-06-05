/**
 * Manual export of the Supabase Cloud database to a local SQL file.
 *
 *   pnpm backup                 # writes ./backups/<timestamp>.sql + .data.sql
 *   pnpm backup ./my-snap.sql   # write to a specific path
 *
 * Uses `pg_dump` directly against the linked project's pooler endpoint.
 * Requires:
 *   - pg_dump on PATH (install via `winget install PostgreSQL.PostgreSQL`
 *     on Windows, `brew install postgresql` on Mac, or apt on Linux)
 *   - SUPABASE_DB_PASSWORD env var set to the project's database password
 *
 * This is belt-and-suspenders alongside Supabase's daily backups (Pro plan).
 * Run weekly during pilot, before any risky migration.
 */

import { execSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { config } from 'dotenv';

config({ path: resolve(process.cwd(), 'apps/web/.env.local') });

const DB_PASSWORD = process.env.SUPABASE_DB_PASSWORD;
if (!DB_PASSWORD) {
  console.error(
    'SUPABASE_DB_PASSWORD not set. Either export it in your shell or add\n' +
      'it to apps/web/.env.local. This is the password you set when creating\n' +
      'the Supabase project (Settings → Database).',
  );
  process.exit(1);
}

// Resolve project ref from the public URL.
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
if (!SUPABASE_URL) {
  console.error('NEXT_PUBLIC_SUPABASE_URL not set.');
  process.exit(1);
}
const refMatch = SUPABASE_URL.match(/https:\/\/([^.]+)\.supabase\.co/);
if (!refMatch) {
  console.error(`Could not extract project ref from ${SUPABASE_URL}.`);
  process.exit(1);
}
const projectRef = refMatch[1];

// Supabase Cloud pooler endpoint (Supavisor). Default region eu-central-1
// for projects created in Frankfurt. Override via SUPABASE_DB_REGION if your
// project lives elsewhere.
const region = process.env.SUPABASE_DB_REGION ?? 'eu-central-1';
const POOLER_HOST = `aws-0-${region}.pooler.supabase.com`;
const POOLER_PORT = 6543;
const POOLER_USER = `postgres.${projectRef}`;

// Verify pg_dump is installed before doing anything irreversible.
try {
  execSync('pg_dump --version', { stdio: 'pipe' });
} catch {
  console.error(
    'pg_dump not found on PATH. Install it:\n' +
      '  Windows: winget install PostgreSQL.PostgreSQL\n' +
      '  Mac:     brew install libpq && brew link --force libpq\n' +
      '  Linux:   apt install postgresql-client',
  );
  process.exit(1);
}

const argPath = process.argv[2];
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const outPath = resolve(process.cwd(), argPath ?? `backups/${stamp}.sql`);
const dataPath = outPath.replace(/\.sql$/, '.data.sql');

mkdirSync(dirname(outPath), { recursive: true });
if (existsSync(outPath)) {
  console.error(`${outPath} already exists. Refusing to overwrite.`);
  process.exit(1);
}

console.log(`Dumping ${projectRef} via ${POOLER_HOST}:${POOLER_PORT}`);
console.log(`  schema → ${outPath}`);
console.log(`  data   → ${dataPath}`);

// PGPASSWORD env var avoids putting the password in the connection string
// (which would show up in `ps` output).
const env = { ...process.env, PGPASSWORD: DB_PASSWORD };

// Schema first — DDL only, public schema. Useful for diffing migrations
// against the live schema.
execSync(
  `pg_dump --schema-only --no-owner --no-privileges --schema=public ` +
    `-h "${POOLER_HOST}" -p ${POOLER_PORT} -U "${POOLER_USER}" -d postgres ` +
    `-f "${outPath}"`,
  { stdio: 'inherit', env },
);

// Data dump.
execSync(
  `pg_dump --data-only --no-owner --no-privileges --schema=public ` +
    `-h "${POOLER_HOST}" -p ${POOLER_PORT} -U "${POOLER_USER}" -d postgres ` +
    `-f "${dataPath}"`,
  { stdio: 'inherit', env },
);

console.log('\nDone. Two files written:');
console.log(`  ${outPath}        (schema)`);
console.log(`  ${dataPath}   (data)`);
console.log('\nTo restore, see docs/OPS-restore.md.');
