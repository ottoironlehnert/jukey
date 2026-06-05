export default function VenueLoading() {
  return (
    <main className="min-h-screen bg-gradient-jukey">
      <div className="mx-auto max-w-2xl px-6 pb-16 pt-10">
        <div className="flex items-end justify-between gap-4">
          <div className="space-y-2">
            <div className="h-3 w-16 animate-pulse rounded bg-muted" />
            <div className="h-12 w-56 animate-pulse rounded-lg bg-muted" />
          </div>
          <div className="h-10 w-32 animate-pulse rounded-full bg-muted" />
        </div>

        <div className="mt-8 h-28 animate-pulse rounded-2xl border border-primary/20 bg-primary/5" />

        <div className="mt-10 space-y-2">
          <div className="h-3 w-20 animate-pulse rounded bg-muted" />
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-3 rounded-2xl border bg-card p-3">
              <div className="h-11 w-11 animate-pulse rounded-lg bg-muted" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-3/5 animate-pulse rounded bg-muted" />
                <div className="h-3 w-2/5 animate-pulse rounded bg-muted" />
              </div>
              <div className="h-7 w-14 animate-pulse rounded-full bg-muted" />
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
