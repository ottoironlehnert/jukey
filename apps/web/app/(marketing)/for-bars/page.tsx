import Link from 'next/link';

export default function ForBarsPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <p className="text-sm font-medium uppercase tracking-widest text-muted-foreground">
        For bar owners
      </p>
      <h1 className="mt-3 text-4xl font-bold tracking-tight">
        Your jukebox, now with a bidding war.
      </h1>
      <p className="mt-6 text-lg text-muted-foreground">
        Customers scan a QR, pick what plays, and pay for it. You keep half. Zero hardware,
        zero playlist babysitting.
      </p>

      <section className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2">
        <Box title="50% revenue share">
          We take 50%, you keep the rest. During the pilot you keep 100% — no cut at all.
        </Box>
        <Box title="No hardware">
          Runs in any browser tab from your existing bar TV or laptop. The customer side is a
          mobile web app — no install.
        </Box>
        <Box title="You stay in control">
          Block any artist or song from the dashboard. Set your base price and bid ceiling.
          Skip a track at any time.
        </Box>
        <Box title="Cash to staff">
          Staff codes give your bartenders a cut of every bid placed with their name attached.
        </Box>
      </section>

      <section className="mt-12 rounded-lg border bg-secondary/40 p-6">
        <h2 className="text-xl font-semibold">Pilot venues</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          We&apos;re hand-picking 3–5 bars in Lisbon for the first month. If your room is the
          kind of place where the music actually matters, drop a line.
        </p>
        <a
          href="mailto:hello@jukey.music?subject=Pilot%20venue%20interest"
          className="mt-4 inline-block rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
        >
          Talk to us
        </a>
        <p className="mt-3 text-xs text-muted-foreground">
          Already onboarded?{' '}
          <Link href="/dashboard/join" className="underline">
            Enter your join code
          </Link>
          .
        </p>
      </section>
    </main>
  );
}

function Box({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border p-5">
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="mt-2 text-sm text-muted-foreground">{children}</p>
    </div>
  );
}
