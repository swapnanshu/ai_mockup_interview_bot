export default function DashboardLoading() {
  return (
    <div
      role="status"
      aria-label="Loading dashboard"
      className="flex flex-col gap-10 animate-pulse"
    >
      <span className="sr-only">Loading your interviews and tracks...</span>

      {/* Hero skeleton */}
      <div className="rounded-3xl border border-light-800 bg-dark-200/60 p-6 sm:p-8 lg:p-10">
        <div className="flex flex-col gap-4 max-w-xl">
          <div className="h-8 w-3/4 rounded-lg bg-light-800/80" />
          <div className="h-4 w-full rounded bg-light-800/60" />
          <div className="h-4 w-2/3 rounded bg-light-800/60" />
          <div className="h-10 w-44 rounded-full bg-light-800/80 mt-2" />
        </div>
      </div>

      {/* Your Interviews section skeleton */}
      <div className="flex flex-col gap-5">
        <div className="h-7 w-48 rounded-lg bg-light-800/80" />
        <div className="interviews-section">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-light-800 bg-dark-200/60 p-6 flex flex-col justify-between gap-8 min-h-[260px]"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="size-12 rounded-xl bg-light-800/80" />
                  <div className="h-6 w-20 rounded-full bg-light-800/60" />
                </div>
                <div className="h-6 w-2/3 rounded bg-light-800/80" />
                <div className="flex gap-3">
                  <div className="h-4 w-24 rounded bg-light-800/60" />
                  <div className="h-4 w-16 rounded bg-light-800/60" />
                </div>
                <div className="h-4 w-full rounded bg-light-800/50" />
              </div>
              <div className="flex items-center justify-between pt-2">
                <div className="flex gap-2">
                  <div className="size-7 rounded-full bg-light-800/70" />
                  <div className="size-7 rounded-full bg-light-800/70" />
                  <div className="size-7 rounded-full bg-light-800/70" />
                </div>
                <div className="h-9 w-28 rounded-full bg-light-800/80" />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Curated Tracks section skeleton */}
      <div className="flex flex-col gap-5">
        <div className="h-7 w-56 rounded-lg bg-light-800/80" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-light-800 bg-dark-200/50 p-5 space-y-3 min-h-[150px]"
            >
              <div className="size-10 rounded-xl bg-light-800/80" />
              <div className="h-5 w-1/2 rounded bg-light-800/80" />
              <div className="h-4 w-full rounded bg-light-800/50" />
              <div className="h-4 w-4/5 rounded bg-light-800/50" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
