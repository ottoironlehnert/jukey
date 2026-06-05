import Link from 'next/link';

const NAV = [
  { href: '/admin', label: 'Overview' },
  { href: '/admin/money', label: 'Money' },
  { href: '/admin/venues', label: 'Venues' },
  { href: '/admin/queue', label: 'Queue' },
  { href: '/admin/users', label: 'Users' },
  { href: '/admin/players', label: 'Players' },
  { href: '/admin/payouts', label: 'Payouts' },
  { href: '/admin/pricing', label: 'Pricing' },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link href="/admin" className="text-lg font-semibold">
            Jukey · Admin
          </Link>
          <nav className="flex gap-4 text-sm">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="text-muted-foreground hover:text-foreground"
              >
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
