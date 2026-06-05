import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Terms · Jukey',
};

const LAST_UPDATED = '2026-05-22';

export default function TermsPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <h1 className="text-3xl font-bold tracking-tight">Terms of service</h1>
      <p className="mt-2 text-sm text-muted-foreground">Last updated: {LAST_UPDATED}</p>

      <Section title="What you&apos;re using">
        <p>
          Jukey is a bidding-based song queue for bars. You scan a QR at a participating venue,
          buy credits, and bid on songs that the venue&apos;s player then plays in order of bid.
          You&apos;re not buying a music product — you&apos;re paying for a queue slot.
        </p>
      </Section>

      <Section title="Credits">
        <ul className="list-disc space-y-1 pl-6">
          <li>Credits are purchased through Stripe in your local currency (EUR).</li>
          <li>Credits never expire.</li>
          <li>Credits are non-transferable between accounts.</li>
          <li>Credits are not legal tender or cryptocurrency. They have no value outside Jukey.</li>
          <li>
            If you&apos;re outbid on a song, your credits are returned in full automatically.
          </li>
        </ul>
      </Section>

      <Section title="Refunds">
        <p>
          We&apos;ll refund credits in cash (back to your card via Stripe) if:
        </p>
        <ul className="list-disc space-y-1 pl-6">
          <li>The song you paid for never played due to a technical failure.</li>
          <li>The venue closed before your song&apos;s turn.</li>
          <li>You can show your bid was processed in error.</li>
        </ul>
        <p>
          Email <a className="underline" href="mailto:hello@jukey.music">hello@jukey.music</a> with
          your transaction ID. We aim to respond within two business days.
        </p>
      </Section>

      <Section title="Acceptable use">
        <p>
          You agree not to:
        </p>
        <ul className="list-disc space-y-1 pl-6">
          <li>Bid on content that is illegal in Portugal or the venue&apos;s country.</li>
          <li>
            Use Jukey to harass other patrons (e.g. repeatedly playing inflammatory content
            targeting an individual present).
          </li>
          <li>
            Attempt to bypass venue blocklists or the platform&apos;s technical controls.
          </li>
          <li>
            Resell credits or queue positions.
          </li>
        </ul>
        <p>
          Each venue may block any song or artist at their own discretion. Their bar, their call.
        </p>
      </Section>

      <Section title="Music rights">
        <p>
          Pilot-phase playback is via YouTube&apos;s public catalog through the official IFrame
          Player API. Public-performance licensing at the venue is the venue&apos;s
          responsibility. We&apos;re migrating to a B2B-licensed music source (Soundtrack Your
          Brand or 7digital) post-pilot.
        </p>
      </Section>

      <Section title="Venue agreement">
        <p>
          Venues using Jukey enter a separate agreement governing revenue share, payouts, and
          uptime expectations. This page does not cover venue obligations.
        </p>
      </Section>

      <Section title="Liability">
        <p>
          Jukey is provided as-is during the pilot phase. We will refund any credits affected by
          a service failure, but we&apos;re not liable for indirect or consequential damages
          (e.g. a bad date because the song didn&apos;t play in time).
        </p>
      </Section>

      <Section title="Governing law">
        <p>
          These terms are governed by Portuguese law. Disputes can be submitted to the consumer
          arbitration centre in Lisbon (CACCL) or to the regular courts of Lisbon.
        </p>
      </Section>

      <Section title="Contact">
        <p>
          Operator: Nanomasters, Lda. — Lisbon, Portugal. Email{' '}
          <a className="underline" href="mailto:hello@jukey.music">hello@jukey.music</a>.
        </p>
      </Section>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="mt-2 space-y-3 text-sm text-muted-foreground">{children}</div>
    </section>
  );
}
