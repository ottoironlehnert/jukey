import Link from 'next/link';

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <Link href="/" className="text-lg font-semibold">
            Jukey
          </Link>
          <nav className="flex items-center gap-6 text-sm">
            <Link href="/how-it-works" className="text-muted-foreground hover:text-foreground">
              How it works
            </Link>
            <Link href="/for-bars" className="text-muted-foreground hover:text-foreground">
              For bars
            </Link>
            <Link
              href="/dashboard"
              className="rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground"
            >
              Venue login
            </Link>
          </nav>
        </div>
      </header>

      {children}

      <footer className="border-t">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-6 text-xs text-muted-foreground">
          <span>© Jukey. Lisbon-built. Pilot phase.</span>
          <span>
            <Link href="/how-it-works" className="underline">
              FAQ
            </Link>{' '}
            ·{' '}
            <Link href="/privacy" className="underline">
              Privacy
            </Link>{' '}
            ·{' '}
            <Link href="/terms" className="underline">
              Terms
            </Link>{' '}
            ·{' '}
            <a href="mailto:hello@jukey.music" className="underline">
              hello@jukey.music
            </a>
          </span>
        </div>
      </footer>
    </div>
  );
}
