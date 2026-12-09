export default function Loading() {
  return (
    <main className="mx-auto max-w-7xl animate-pulse px-4 py-6 sm:px-6 lg:px-8 lg:py-8" aria-busy="true" aria-label="Loading">
      <div className="h-8 w-56 rounded-lg bg-line" />
      <div className="card mt-5 h-36" />
      <div className="card mt-4 divide-y divide-line">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="flex gap-6 px-4 py-4">
            <div className="h-4 w-40 rounded bg-line" />
            <div className="h-4 w-56 rounded bg-surface-2" />
            <div className="h-4 w-48 rounded bg-surface-2" />
          </div>
        ))}
      </div>
    </main>
  );
}
