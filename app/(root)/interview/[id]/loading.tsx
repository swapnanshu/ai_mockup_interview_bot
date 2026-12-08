export default function InterviewRoomLoading() {
  return (
    <div
      role="status"
      aria-label="Loading interview room"
      className="flex flex-col gap-8 w-full animate-pulse"
    >
      <span className="sr-only">Loading voice interview room...</span>

      {/* Session header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="size-10 rounded-full bg-light-800/80" />
          <div className="h-7 w-56 rounded-lg bg-light-800/80" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-8 w-20 rounded-lg bg-light-800/70" />
          <div className="h-8 w-24 rounded-lg bg-light-800/70" />
          <div className="h-8 w-28 rounded-lg bg-light-800/70" />
        </div>
      </div>

      {/* Call stage cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full">
        <div className="rounded-2xl border border-light-800 bg-dark-200/60 min-h-[260px] sm:min-h-[340px] flex flex-col items-center justify-center gap-4 p-6">
          <div className="size-28 rounded-full bg-light-800/80" />
          <div className="h-5 w-36 rounded bg-light-800/70" />
        </div>
        <div className="rounded-2xl border border-light-800 bg-dark-200/60 min-h-[260px] sm:min-h-[340px] flex flex-col items-center justify-center gap-4 p-6">
          <div className="size-28 rounded-full bg-light-800/80" />
          <div className="h-5 w-32 rounded bg-light-800/70" />
        </div>
      </div>

      {/* Controls bar */}
      <div className="flex items-center justify-center gap-4">
        <div className="h-12 w-36 rounded-full bg-light-800/80" />
      </div>
    </div>
  );
}
