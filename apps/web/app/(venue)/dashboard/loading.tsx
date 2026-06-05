export default function DashboardLoading() {
  return (
    <main className="mx-auto max-w-6xl px-6 py-10">
      <div className="h-8 w-32 animate-pulse rounded bg-muted" />

      <section className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="rounded-lg border p-5">
            <div className="h-3 w-20 animate-pulse rounded bg-muted" />
            <div className="mt-3 h-8 w-28 animate-pulse rounded bg-muted" />
          </div>
        ))}
      </section>

      <section className="mt-8 rounded-lg border p-5">
        <div className="h-3 w-36 animate-pulse rounded bg-muted" />
        <div className="mt-4 h-64 animate-pulse rounded bg-muted" />
      </section>
    </main>
  );
}
