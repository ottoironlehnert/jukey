import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { stripe } from '@/lib/stripe';
import { logger } from '@/lib/log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type CheckResult = { name: string; ok: boolean; ms: number; detail?: string };

async function timed<T>(name: string, fn: () => Promise<T>): Promise<CheckResult> {
  const start = Date.now();
  try {
    await fn();
    return { name, ok: true, ms: Date.now() - start };
  } catch (e) {
    return {
      name,
      ok: false,
      ms: Date.now() - start,
      detail: e instanceof Error ? e.message : 'unknown error',
    };
  }
}

export async function GET(request: Request) {
  const log = logger(request);

  const supabase = createAdminClient();
  const checks = await Promise.all([
    timed('database', async () => {
      const { error } = await supabase.from('venues').select('id', { head: true, count: 'exact' }).limit(1);
      if (error) throw error;
    }),
    timed('stripe', async () => {
      // Cheap call — fetch account info. If Stripe is reachable + key valid, succeeds fast.
      await stripe().balance.retrieve();
    }),
    timed('youtube', async () => {
      if (!process.env.YOUTUBE_API_KEY) throw new Error('YOUTUBE_API_KEY not set');
      const url = new URL('https://www.googleapis.com/youtube/v3/videos');
      url.searchParams.set('key', process.env.YOUTUBE_API_KEY);
      url.searchParams.set('id', 'dQw4w9WgXcQ'); // Public, evergreen
      url.searchParams.set('part', 'id');
      const r = await fetch(url.toString(), { cache: 'no-store' });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
    }),
  ]);

  const allOk = checks.every((c) => c.ok);
  log.info({ checks, allOk }, 'status.probed');

  return NextResponse.json(
    {
      ok: allOk,
      version: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? 'local',
      env: process.env.VERCEL_ENV ?? 'local',
      checked_at: new Date().toISOString(),
      checks,
    },
    {
      status: allOk ? 200 : 503,
      headers: { 'cache-control': 'no-store, max-age=0' },
    },
  );
}
