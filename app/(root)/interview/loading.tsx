export default function InterviewSetupLoading() {
  return (
    <div
      role="status"
      aria-label="Loading interview setup"
      className="flex flex-col gap-8 max-w-4xl mx-auto w-full animate-pulse"
    >
      <span className="sr-only">Loading interview setup wizard...</span>

      {/* Header */}
      <div className="space-y-3">
        <div className="h-8 w-64 rounded-lg bg-light-800/80" />
        <div className="h-4 w-96 max-w-full rounded bg-light-800/60" />
      </div>

      {/* Mode switcher pills */}
      <div className="flex gap-3">
        <div className="h-11 w-40 rounded-full bg-light-800/80" />
        <div className="h-11 w-40 rounded-full bg-light-800/60" />
      </div>

      {/* Candidate Profile Card skeleton */}
      <div className="rounded-2xl border border-light-800 bg-dark-200/60 p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="h-5 w-48 rounded bg-light-800/80" />
          <div className="h-9 w-32 rounded-full bg-light-800/70" />
        </div>
        <div className="h-4 w-3/4 rounded bg-light-800/50" />
      </div>

      {/* Setup form card skeleton */}
      <div className="rounded-2xl border border-light-800 bg-dark-200/60 p-6 space-y-6">
        <div className="space-y-2">
          <div className="h-4 w-32 rounded bg-light-800/70" />
          <div className="h-12 w-full rounded-xl bg-light-800/60" />
        </div>
        <div className="space-y-2">
          <div className="h-4 w-40 rounded bg-light-800/70" />
          <div className="flex flex-wrap gap-2">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="h-9 w-24 rounded-full bg-light-800/70" />
            ))}
          </div>
        </div>
        <div className="space-y-2">
          <div className="h-4 w-36 rounded bg-light-800/70" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="h-20 rounded-xl bg-light-800/60" />
            <div className="h-20 rounded-xl bg-light-800/60" />
          </div>
        </div>
        <div className="h-12 w-48 rounded-full bg-light-800/80" />
      </div>
    </div>
  );
}
