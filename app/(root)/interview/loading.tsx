export default function InterviewSetupLoading() {
  return (
    <div
      role="status"
      aria-label="Loading interview setup"
      className="space-y-6 w-full animate-pulse"
    >
      <span className="sr-only">Loading interview setup wizard...</span>

      {/* Breadcrumb + Header */}
      <div className="space-y-2">
        <div className="h-4 w-32 rounded bg-light-800/60" />
        <div className="h-8 w-64 rounded-lg bg-light-800/80" />
        <div className="h-4 w-96 max-w-full rounded bg-light-800/50" />
      </div>

      {/* ARIA Mode Switcher Tablist */}
      <div className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto rounded-2xl sm:rounded-full border border-light-800 bg-dark-200 p-1 gap-1">
        <div className="h-10 sm:w-40 rounded-xl sm:rounded-full bg-light-800/80" />
        <div className="h-10 sm:w-40 rounded-xl sm:rounded-full bg-light-800/40" />
      </div>

      {/* Main JD / Curated Config Card */}
      <div className="rounded-2xl border border-light-800 bg-dark-200/70 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-1.5">
            <div className="h-5 w-44 rounded bg-light-800/80" />
            <div className="h-3.5 w-72 max-w-full rounded bg-light-800/50" />
          </div>
          <div className="h-9 w-44 rounded-lg bg-light-800/70" />
        </div>
        <div className="h-36 w-full rounded-xl bg-light-800/50" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-light-800/70">
          <div className="space-y-2">
            <div className="h-3.5 w-24 rounded bg-light-800/60" />
            <div className="h-10 w-full rounded-lg bg-light-800/60" />
          </div>
          <div className="space-y-2">
            <div className="h-3.5 w-36 rounded bg-light-800/60" />
            <div className="h-10 w-full rounded-lg bg-light-800/60" />
          </div>
          <div className="space-y-2">
            <div className="h-3.5 w-28 rounded bg-light-800/60" />
            <div className="flex flex-wrap gap-2">
              <div className="h-8 w-24 rounded-full bg-light-800/70" />
              <div className="h-8 w-24 rounded-full bg-light-800/70" />
              <div className="h-8 w-24 rounded-full bg-light-800/70" />
            </div>
          </div>
          <div className="space-y-2">
            <div className="h-3.5 w-28 rounded bg-light-800/60" />
            <div className="flex flex-wrap gap-2">
              <div className="h-8 w-20 rounded-full bg-light-800/70" />
              <div className="h-8 w-24 rounded-full bg-light-800/70" />
              <div className="h-8 w-20 rounded-full bg-light-800/70" />
            </div>
          </div>
        </div>
      </div>

      {/* Candidate Profile Card */}
      <div className="rounded-2xl border border-light-800 bg-dark-200/70 p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-1.5">
            <div className="h-5 w-56 rounded bg-light-800/80" />
            <div className="h-3.5 w-80 max-w-full rounded bg-light-800/50" />
          </div>
          <div className="h-8 w-24 rounded-lg bg-light-800/60" />
        </div>
        <div className="h-10 w-56 rounded-lg bg-light-800/60" />
      </div>

      {/* Duration Preset Card */}
      <div className="rounded-2xl border border-light-800 bg-dark-200/70 p-4 sm:p-5 space-y-4">
        <div className="space-y-1.5">
          <div className="h-4 w-32 rounded bg-light-800/80" />
          <div className="h-3.5 w-72 max-w-full rounded bg-light-800/50" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="h-20 rounded-xl bg-light-800/60" />
          <div className="h-20 rounded-xl bg-light-800/60" />
        </div>
      </div>

      {/* Privacy Notice & Submit Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-light-800 bg-dark-200/50 px-4 sm:px-5 py-4">
        <div className="h-4 w-96 max-w-full rounded bg-light-800/50" />
        <div className="h-11 w-full sm:w-52 rounded-full bg-light-800/80" />
      </div>
    </div>
  );
}
