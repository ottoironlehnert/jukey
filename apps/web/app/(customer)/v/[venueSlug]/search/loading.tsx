export default function SearchLoading() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-10">
      <div className="mb-6 flex items-baseline justify-between">
        <div className="h-7 w-32 animate-pulse rounded bg-muted" />
        <div className="h-4 w-12 animate-pulse rounded bg-muted" />
      </div>
      <div className="h-12 w-full animate-pulse rounded-md bg-muted" />
      <div className="mt-2 h-3 w-24 animate-pulse rounded bg-muted" />
    </main>
  );
}
