export default function FeedbackLoading() {
  return (
    <div
      role="status"
      aria-label="Loading feedback report"
      className="section-feedback max-w-6xl mx-auto w-full flex flex-col gap-6 animate-pulse"
    >
      <span className="sr-only">Loading your 6-zone feedback report...</span>

      {/* Attempt history pills */}
      <div className="flex gap-2 overflow-hidden">
        <div className="h-9 w-32 rounded-full bg-light-800/80" />
        <div className="h-9 w-32 rounded-full bg-light-800/60" />
      </div>

      {/* Overall summary banner */}
      <div className="rounded-2xl border border-light-800 bg-dark-200/60 p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2.5">
            <div className="h-8 w-64 rounded-lg bg-light-800/80" />
            <div className="h-4 w-48 rounded bg-light-800/60" />
          </div>
          <div className="flex items-center gap-3">
            <div className="h-14 w-24 rounded-2xl bg-light-800/80" />
            <div className="h-9 w-28 rounded-full bg-light-800/70" />
          </div>
        </div>
        <div className="space-y-2">
          <div className="h-4 w-full rounded bg-light-800/50" />
          <div className="h-4 w-5/6 rounded bg-light-800/50" />
        </div>
      </div>

      {/* 6-zone scorecard grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="rounded-2xl border border-light-800 bg-dark-200/60 p-5 space-y-3 min-h-[160px]"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="h-5 w-40 rounded bg-light-800/80" />
              <div className="h-6 w-16 rounded-full bg-light-800/70" />
            </div>
            <div className="h-4 w-full rounded bg-light-800/50" />
            <div className="h-4 w-4/5 rounded bg-light-800/50" />
            <div className="h-8 w-36 rounded-lg bg-light-800/60 mt-2" />
          </div>
        ))}
      </div>

      {/* Transcript block skeleton */}
      <div className="rounded-2xl border border-light-800 bg-dark-200/50 p-6 space-y-3">
        <div className="h-6 w-44 rounded bg-light-800/80" />
        <div className="h-16 w-full rounded-xl bg-light-800/50" />
        <div className="h-16 w-full rounded-xl bg-light-800/50" />
      </div>
    </div>
  );
}
