export default function FeedbackLoading() {
  return (
    <div
      role="status"
      aria-label="Loading feedback report"
      className="section-feedback max-w-6xl mx-auto w-full flex flex-col gap-6 animate-pulse"
    >
      <span className="sr-only">Loading your 6-zone feedback report...</span>

      {/* AttemptHistoryBar card skeleton */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-light-800 bg-dark-200/80 p-3.5 sm:p-4">
        <div className="flex items-center gap-2 overflow-hidden">
          <div className="h-4 w-16 rounded bg-light-800/60 shrink-0" />
          <div className="h-8 w-36 rounded-full bg-light-800/80 shrink-0" />
          <div className="h-8 w-36 rounded-full bg-light-800/60 shrink-0" />
        </div>
        <div className="h-9 w-full sm:w-36 rounded-full bg-light-800/80 shrink-0" />
      </div>

      {/* Summary Header Card + Embedded 6-Zone Overview Chart */}
      <div className="rounded-2xl border border-light-800 bg-dark-200/80 p-5 sm:p-6 flex flex-col gap-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex gap-2">
              <div className="h-5 w-14 rounded-full bg-light-800/60" />
              <div className="h-5 w-20 rounded-full bg-light-800/60" />
              <div className="h-5 w-20 rounded-full bg-light-800/60" />
            </div>
            <div className="h-8 w-72 max-w-full rounded-lg bg-light-800/80" />
          </div>
          <div className="flex items-center gap-3">
            <div className="h-12 w-24 rounded-xl bg-light-800/80" />
            <div className="h-9 w-28 rounded-full bg-light-800/70" />
          </div>
        </div>

        <div className="flex flex-wrap gap-5 border-t border-light-800 pt-4">
          <div className="h-4 w-32 rounded bg-light-800/50" />
          <div className="h-4 w-28 rounded bg-light-800/50" />
          <div className="h-4 w-52 rounded bg-light-800/50" />
        </div>

        <div className="space-y-2">
          <div className="h-4 w-full rounded bg-light-800/50" />
          <div className="h-4 w-5/6 rounded bg-light-800/50" />
        </div>

        {/* Embedded ZoneOverviewChart skeleton */}
        <div className="rounded-2xl border border-light-800 bg-dark-300/60 p-4 sm:p-5 flex flex-col gap-3.5">
          <div className="flex items-center justify-between">
            <div className="h-4 w-40 rounded bg-light-800/80" />
            <div className="hidden sm:flex gap-3">
              <div className="h-3 w-16 rounded bg-light-800/50" />
              <div className="h-3 w-16 rounded bg-light-800/50" />
              <div className="h-3 w-16 rounded bg-light-800/50" />
            </div>
          </div>
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="h-3.5 w-48 rounded bg-light-800/70" />
                <div className="h-4 w-24 rounded-full bg-light-800/60" />
              </div>
              <div className="h-2 w-full rounded-full bg-light-800/60" />
            </div>
          ))}
        </div>
      </div>

      {/* Strengths & Areas for Improvement 2-col row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-light-800 bg-dark-200/70 p-5 space-y-3">
          <div className="h-5 w-36 rounded bg-light-800/80" />
          <div className="h-4 w-full rounded bg-light-800/50" />
          <div className="h-4 w-5/6 rounded bg-light-800/50" />
        </div>
        <div className="rounded-2xl border border-light-800 bg-dark-200/70 p-5 space-y-3">
          <div className="h-5 w-44 rounded bg-light-800/80" />
          <div className="h-4 w-full rounded bg-light-800/50" />
          <div className="h-4 w-5/6 rounded bg-light-800/50" />
        </div>
      </div>

      {/* 6-Zone Assessment Breakdown grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="rounded-2xl border border-light-800 bg-dark-200/70 p-5 space-y-3 min-h-[180px]"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="h-5 w-44 rounded bg-light-800/80" />
              <div className="h-6 w-20 rounded-full bg-light-800/70" />
            </div>
            <div className="h-4 w-full rounded bg-light-800/50" />
            <div className="h-4 w-4/5 rounded bg-light-800/50" />
            <div className="h-14 w-full rounded-xl bg-light-800/40" />
          </div>
        ))}
      </div>

      {/* Turn-Indexed Transcript skeleton */}
      <div className="rounded-2xl border border-light-800 bg-dark-200/70 p-5 space-y-3">
        <div className="h-5 w-48 rounded bg-light-800/80" />
        <div className="h-16 w-full rounded-xl bg-light-800/50" />
        <div className="h-16 w-full rounded-xl bg-light-800/50" />
      </div>
    </div>
  );
}
