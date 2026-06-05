import Link from 'next/link';
import { myVenues } from '@/lib/venue';

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Note: the children may themselves redirect to /dashboard/join when the
  // user has no venues. We still try myVenues() here to show the nav, but
  // tolerate an empty list (the inner page handles the redirect).
  let venues: Awaited<ReturnType<typeof myVenues>> = [];
  try {
    venues = await myVenues();
  } catch {
    venues = [];
  }

  const navItems = [
    { href: '/dashboard', label: 'Overview' },
    { href: '/dashboard/settings', label: 'Settings' },
    { href: '/dashboard/blocklist', label: 'Blocklist' },
    { href: '/dashboard/staff', label: 'Staff codes' },
    { href: '/dashboard/payouts', label: 'Payouts' },
  ];

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-6">
            <Link href="/dashboard" className="text-lg font-semibold">
              Jukey · Venue
            </Link>
            {venues.length > 0 && (
              <span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium">
                {venues[0].name}
                {venues.length > 1 && (
                  <span className="ml-2 text-muted-foreground">+{venues.length - 1} more</span>
                )}
              </span>
            )}
          </div>
          <nav className="flex gap-4 text-sm">
            {navItems.map((item) => (
              <Link key={item.href} href={item.href} className="text-muted-foreground hover:text-foreground">
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      {children}
    </div>
  );
}
