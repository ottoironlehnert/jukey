import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Privacy · Jukey',
};

const LAST_UPDATED = '2026-05-22';

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <h1 className="text-3xl font-bold tracking-tight">Privacy policy</h1>
      <p className="mt-2 text-sm text-muted-foreground">Last updated: {LAST_UPDATED}</p>

      <Section title="Who we are">
        <p>
          Jukey is operated by Nanomasters, Lda., a Portuguese company based in Lisbon. Contact:{' '}
          <a className="underline" href="mailto:hello@jukey.music">hello@jukey.music</a>.
        </p>
      </Section>

      <Section title="What we collect">
        <ul className="list-disc space-y-1 pl-6">
          <li>
            <strong>Email address</strong> — required to sign in and to receive transactional
            emails (purchase receipts, refund confirmations, outbid notifications).
          </li>
          <li>
            <strong>Bid + transaction history</strong> — every credit purchase, bid, refund, and
            payout, tied to your user ID. Kept indefinitely for accounting and dispute resolution.
          </li>
          <li>
            <strong>Payment details</strong> — handled exclusively by Stripe. We never see, store,
            or process your card number. We retain only Stripe&apos;s opaque payment intent IDs.
          </li>
          <li>
            <strong>Venue + session context</strong> — which venue you scanned, which songs you
            bid on. Used to compute the queue and to pay venues their share.
          </li>
          <li>
            <strong>Error reports</strong> — when something breaks, we capture diagnostic events
            via Sentry. PII (emails, phones, Stripe IDs) is stripped at the SDK boundary before
            it leaves the device. See{' '}
            <code className="font-mono text-xs">apps/web/lib/sentry-scrub.ts</code> in our
            public-facing audit log.
          </li>
          <li>
            <strong>Anonymous analytics</strong> — page views on marketing pages only. Cookie-free
            via Plausible (or similar). No tracking on the customer bid flow.
          </li>
        </ul>
      </Section>

      <Section title="What we don't collect">
        <ul className="list-disc space-y-1 pl-6">
          <li>Credit card numbers (Stripe holds these).</li>
          <li>Government identifiers (tax ID, passport, etc.).</li>
          <li>Location data beyond the venue you chose to scan.</li>
          <li>Phone numbers (unless you choose to give one for support).</li>
          <li>Profile photos or social-network logins (we only use email magic-link sign-in).</li>
        </ul>
      </Section>

      <Section title="Where the data lives">
        <p>
          Our database (Supabase) is hosted in Frankfurt, Germany — within the EU. Stripe processes
          payments under EU-US Data Privacy Framework safeguards. YouTube&apos;s catalog lookups
          happen server-side and don&apos;t carry your identity.
        </p>
      </Section>

      <Section title="Your rights under GDPR">
        <p>
          You can ask us to export everything we hold about you, correct anything wrong, or delete
          your account. Email{' '}
          <a className="underline" href="mailto:hello@jukey.music">hello@jukey.music</a> from the
          address on file and we&apos;ll respond within 30 days. Deletion removes your profile,
          transactions, and bids; venue payout records may be retained for accounting purposes as
          required by Portuguese tax law.
        </p>
      </Section>

      <Section title="Cookies">
        <p>
          We set one strictly-necessary cookie on the player device (the bearer token). The
          customer-facing flow uses Supabase auth cookies (session + refresh) that are essential
          for sign-in. No advertising or cross-site tracking cookies are used.
        </p>
      </Section>

      <Section title="Changes">
        <p>
          We&apos;ll update this page if our processing changes. The &quot;last updated&quot; date
          at the top reflects the most recent revision.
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
