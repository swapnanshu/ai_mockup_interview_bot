export default function DashboardLoading() {
  return (
    <div
      role="status"
      aria-label="Loading dashboard"
      className="flex flex-col gap-10 animate-pulse"
    >
      <span className="sr-only">Loading your interviews and tracks...</span>

      {/* Command Hero + Readiness Snapshot skeleton */}
      <div className="card-cta flex-col lg:flex-row gap-6 lg:gap-10 border border-primary-200/10">
        <div className="flex flex-col gap-4 flex-1 min-w-0">
          <div className="h-6 w-48 rounded-full bg-light-800/80" />
          <div className="h-9 w-4/5 rounded-lg bg-light-800/80" />
          <div className="h-4 w-full max-w-xl rounded bg-light-800/60" />
          <div className="h-4 w-3/4 max-w-md rounded bg-light-800/50" />
          <div className="flex flex-wrap gap-3 pt-1">
            <div className="h-10 w-48 rounded-full bg-light-800/80" />
            <div className="h-10 w-40 rounded-full bg-light-800/60" />
          </div>
        </div>

        {/* Readiness Snapshot card skeleton */}
        <div className="w-full lg:w-[340px] shrink-0 rounded-2xl border border-light-800 bg-dark-200/60 p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="h-3.5 w-32 rounded bg-light-800/80" />
            <div className="size-4 rounded bg-light-800/70" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-light-800 bg-dark-300/70 p-3 space-y-2">
              <div className="h-3 w-16 rounded bg-light-800/60" />
              <div className="h-7 w-20 rounded bg-light-800/80" />
            </div>
            <div className="rounded-xl border border-light-800 bg-dark-300/70 p-3 space-y-2">
              <div className="h-3 w-20 rounded bg-light-800/60" />
              <div className="h-7 w-12 rounded bg-light-800/80" />
            </div>
          </div>
          <div className="h-10 w-full rounded-xl bg-light-800/60" />
        </div>
      </div>

      {/* Your Interviews section + Filter & Search bar skeleton */}
      <div className="flex flex-col gap-5">
        <div className="space-y-1.5">
          <div className="h-7 w-44 rounded-lg bg-light-800/80" />
          <div className="h-4 w-80 max-w-full rounded bg-light-800/50" />
        </div>

        {/* Filter chips + search input */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div
                key={idx}
                className="h-8 w-20 rounded-full bg-light-800/70"
              />
            ))}
          </div>
          <div className="h-9 w-full sm:w-64 rounded-full bg-light-800/70" />
        </div>

        <div className="interviews-section">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-light-800 bg-dark-200/60 p-6 flex flex-col justify-between gap-6 min-h-[280px]"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="size-12 rounded-2xl bg-light-800/80" />
                  <div className="h-6 w-20 rounded-full bg-light-800/60" />
                </div>
                <div className="h-6 w-3/4 rounded bg-light-800/80" />
                <div className="flex flex-wrap gap-1.5">
                  <div className="h-5 w-16 rounded-full bg-light-800/60" />
                  <div className="h-5 w-20 rounded-full bg-light-800/60" />
                  <div className="h-5 w-14 rounded-full bg-light-800/60" />
                </div>
                <div className="flex gap-4 pt-1">
                  <div className="h-3.5 w-24 rounded bg-light-800/60" />
                  <div className="h-3.5 w-24 rounded bg-light-800/60" />
                </div>
                <div className="h-4 w-full rounded bg-light-800/50" />
              </div>
              <div className="flex items-center justify-between gap-2 pt-3 border-t border-light-800/70">
                <div className="flex">
                  <div className="size-8 rounded-full bg-light-800/70" />
                  <div className="size-8 -ml-2 rounded-full bg-light-800/60" />
                  <div className="size-8 -ml-2 rounded-full bg-light-800/50" />
                </div>
                <div className="flex gap-2">
                  <div className="h-9 w-20 rounded-full bg-light-800/60" />
                  <div className="h-9 w-20 rounded-full bg-light-800/80" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Curated Tracks section skeleton */}
      <div className="flex flex-col gap-5">
        <div className="flex items-end justify-between gap-2">
          <div className="space-y-1.5">
            <div className="h-7 w-52 rounded-lg bg-light-800/80" />
            <div className="h-4 w-72 max-w-full rounded bg-light-800/50" />
          </div>
          <div className="h-4 w-28 rounded bg-light-800/60" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-light-800 bg-dark-200/50 p-5 flex flex-col justify-between gap-4 min-h-[155px]"
            >
              <div className="space-y-2.5">
                <div className="flex items-center gap-2.5">
                  <div className="size-8 rounded-lg bg-light-800/80" />
                  <div className="h-5 w-32 rounded bg-light-800/80" />
                </div>
                <div className="h-4 w-full rounded bg-light-800/50" />
                <div className="h-4 w-4/5 rounded bg-light-800/50" />
              </div>
              <div className="flex gap-1.5">
                <div className="h-5 w-14 rounded-md bg-light-800/60" />
                <div className="h-5 w-16 rounded-md bg-light-800/60" />
                <div className="h-5 w-14 rounded-md bg-light-800/60" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
