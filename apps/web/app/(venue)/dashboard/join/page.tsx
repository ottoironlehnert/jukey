import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

async function claim(formData: FormData) {
  'use server';
  const code = String(formData.get('code') ?? '').trim();
  if (!code) redirect('/dashboard/join?error=code_required');

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect(`/auth/magic-link?next=${encodeURIComponent(`/dashboard/join?code=${code}`)}`);
  }

  const { data, error } = await supabase.rpc('claim_venue', { p_code: code });
  if (error) {
    redirect(`/dashboard/join?error=${encodeURIComponent(error.message)}`);
  }
  const result = data as { ok: boolean; error?: string; venue_slug?: string };
  if (!result.ok) {
    redirect(`/dashboard/join?error=${encodeURIComponent(result.error ?? 'unknown')}`);
  }
  redirect('/dashboard');
}

export default async function JoinPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string; error?: string }>;
}) {
  const { code = '', error } = await searchParams;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect(
      `/auth/magic-link?next=${encodeURIComponent(`/dashboard/join${code ? `?code=${code}` : ''}`)}`,
    );
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-6 py-12">
      <h1 className="text-2xl font-semibold">Join your venue</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Enter the venue join code you were given.
      </p>

      {error && (
        <p className="mt-4 rounded-md border border-destructive bg-destructive/10 p-3 text-sm text-destructive">
          {decodeURIComponent(error)}
        </p>
      )}

      <form action={claim} className="mt-6 space-y-4">
        <label className="block">
          <span className="text-sm font-medium">Code</span>
          <input
            type="text"
            name="code"
            required
            autoComplete="off"
            defaultValue={code}
            placeholder="e.g. ABC23FXYZP"
            className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-sm uppercase tracking-widest"
          />
        </label>
        <button
          type="submit"
          className="w-full rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
        >
          Claim venue
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Don&apos;t have a code?{' '}
        <Link href="/" className="underline">
          Talk to the platform admin
        </Link>
      </p>
    </main>
  );
}
