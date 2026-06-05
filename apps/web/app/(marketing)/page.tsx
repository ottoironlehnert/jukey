import Link from 'next/link';

export default function MarketingHome() {
  return (
    <main>
      <section className="bg-gradient-jukey">
        <div className="mx-auto max-w-3xl px-6 py-28 text-center">
          <p className="inline-block rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-medium uppercase tracking-widest text-primary">
            Live in Lisbon · pilot
          </p>
          <h1 className="mt-6 text-5xl font-bold tracking-tight sm:text-6xl">
            Bid to play your song next.
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
            Scan the QR at your table. Search any song. Outbid the room. Hear your track in
            minutes — not at last call.
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <Link
              href="/how-it-works"
              className="rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-sm transition hover:scale-[1.02] hover:shadow"
            >
              How it works
            </Link>
            <Link
              href="/for-bars"
              className="rounded-full border border-foreground/15 bg-background px-6 py-3 text-sm font-semibold transition hover:border-foreground/30 hover:bg-accent"
            >
              I run a bar
            </Link>
          </div>
        </div>
      </section>

      <section className="border-t bg-secondary/30">
        <div className="mx-auto grid max-w-4xl grid-cols-1 gap-8 px-6 py-16 sm:grid-cols-3">
          <Step n="1" title="Scan">
            QR codes on every table drop you straight into the venue&apos;s queue. No app, no
            sign-up until you bid.
          </Step>
          <Step n="2" title="Pick + bid">
            Search any song. Set your bid — the bigger, the sooner. If someone outbids you,
            you&apos;ll see and can raise.
          </Step>
          <Step n="3" title="Hear it">
            Highest bid plays next. Lose your slot? Your credits come straight back, no
            paperwork.
          </Step>
        </div>
      </section>
    </main>
  );
}

function Step({
  n,
  title,
  children,
}: {
  n: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <p className="text-3xl font-bold tabular-nums text-muted-foreground">{n}</p>
      <h2 className="mt-2 text-lg font-semibold">{title}</h2>
      <p className="mt-2 text-sm text-muted-foreground">{children}</p>
    </div>
  );
}
