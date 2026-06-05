import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

async function sendMagicLink(formData: FormData) {
  'use server';
  const email = String(formData.get('email') ?? '');
  const next = String(formData.get('next') ?? '/');

  const supabase = await createClient();
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo: `${appUrl}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });

  if (error) {
    redirect(`/auth/magic-link?error=${encodeURIComponent(error.message)}&next=${encodeURIComponent(next)}`);
  }
  redirect(`/auth/magic-link?sent=1&next=${encodeURIComponent(next)}`);
}

export default async function MagicLinkPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; sent?: string; error?: string }>;
}) {
  const { next = '/', sent, error } = await searchParams;

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-6 py-12">
      <h1 className="text-2xl font-semibold">Magic link sign-in</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        We&apos;ll email you a one-time link to sign in.
      </p>

      {error && (
        <p className="mt-4 rounded-md border border-destructive bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </p>
      )}

      {sent ? (
        <p className="mt-6 rounded-md border bg-secondary p-4 text-sm">
          Check your inbox for the sign-in link.
        </p>
      ) : (
        <form action={sendMagicLink} className="mt-6 space-y-4">
          <input type="hidden" name="next" value={next} />
          <label className="block">
            <span className="text-sm font-medium">Email</span>
            <input
              type="email"
              name="email"
              required
              autoComplete="email"
              className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            />
          </label>
          <button
            type="submit"
            className="w-full rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
          >
            Send magic link
          </button>
        </form>
      )}

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Or{' '}
        <Link href="/auth/login" className="underline">
          sign in with a password
        </Link>
      </p>
    </main>
  );
}
