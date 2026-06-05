export default function HowItWorksPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <p className="text-sm font-medium uppercase tracking-widest text-muted-foreground">
        How it works
      </p>
      <h1 className="mt-3 text-4xl font-bold tracking-tight">
        Bid, hear, repeat.
      </h1>

      <ol className="mt-10 space-y-8">
        <Step n="1" title="Scan the QR at your table">
          It opens a page for that specific bar. You&apos;ll see what&apos;s playing, what&apos;s
          queued, and the current minimum bid.
        </Step>
        <Step n="2" title="Add credits">
          Pick a bundle — from €6 to €50 — and pay with Stripe. Bigger bundles include bonus
          credits. Credits never expire.
        </Step>
        <Step n="3" title="Search any song">
          Powered by YouTube&apos;s catalog. Search by song, artist, album — anything.
        </Step>
        <Step n="4" title="Set your bid">
          The minimum starts low and rises with how busy the bar is. Slide higher to jump the
          queue.
        </Step>
        <Step n="5" title="Watch the queue update live">
          If someone outbids your song, you get every credit back automatically and can raise
          to take the slot back.
        </Step>
        <Step n="6" title="Hear it">
          The venue&apos;s screen plays the top bid as soon as the current song finishes.
        </Step>
      </ol>

      <section className="mt-16 rounded-lg border bg-secondary/40 p-6">
        <h2 className="text-lg font-semibold">FAQ</h2>
        <dl className="mt-4 space-y-4 text-sm">
          <Faq q="Do I need an app?">
            No. Just the camera on your phone for the QR.
          </Faq>
          <Faq q="What happens if my song is outbid?">
            Your credits come back instantly. You can re-bid for the same song or pick
            something else.
          </Faq>
          <Faq q="Why didn't my exact track show up?">
            Search uses YouTube. Some songs aren&apos;t on YouTube, and bars can block songs or
            artists they don&apos;t want played.
          </Faq>
          <Faq q="Where does the money go?">
            Half goes to the bar, the rest covers song licensing and platform costs. During the
            pilot the bar keeps 100%.
          </Faq>
          <Faq q="Can I get a refund?">
            For technical glitches or songs that never played: yes. Email{' '}
            <a className="underline" href="mailto:hello@jukey.music">
              hello@jukey.music
            </a>
            .
          </Faq>
        </dl>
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
    <li className="flex gap-4">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-sm font-semibold">
        {n}
      </span>
      <div>
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{children}</p>
      </div>
    </li>
  );
}

function Faq({ q, children }: { q: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="font-medium">{q}</dt>
      <dd className="mt-1 text-muted-foreground">{children}</dd>
    </div>
  );
}
