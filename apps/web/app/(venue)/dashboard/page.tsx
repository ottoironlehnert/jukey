import { resolveDashboardVenue } from '@/lib/venue';
import { revenueSummary } from '@/lib/revenue';
import { RevenueChart } from '@/components/venue/RevenueChart';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const { venueId } = await resolveDashboardVenue();
  const rev = await revenueSummary(venueId, 14);

  return (
    <main className="mx-auto max-w-6xl px-6 py-10">
      <h1 className="text-2xl font-bold tracking-tight">Overview</h1>

      <section className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card label="Today" cents={rev.todayCents} />
        <Card label="Last 7 days" cents={rev.weekCents} />
        <Card label="This month" cents={rev.monthCents} />
      </section>

      <section className="mt-8 rounded-lg border p-5">
        <h2 className="mb-4 text-sm font-medium text-muted-foreground">
          Daily gross — last 14 days
        </h2>
        <RevenueChart data={rev.daily} />
      </section>
    </main>
  );
}

function Card({ label, cents }: { label: string; cents: number }) {
  return (
    <div className="rounded-lg border p-5">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-2 text-3xl font-semibold tabular-nums">
        €{(cents / 100).toFixed(2)}
      </p>
    </div>
  );
}
