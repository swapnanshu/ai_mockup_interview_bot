export default function InterviewRoomLoading() {
  return (
    <div
      role="status"
      aria-label="Loading interview room"
      className="-mt-3 sm:-mt-4 flex flex-col gap-4 w-full animate-pulse"
    >
      <span className="sr-only">Loading voice interview workspace...</span>

      {/* Compact Session Header matching app/(root)/interview/[id]/page.tsx */}
      <div className="flex flex-col gap-2 pb-3 border-b border-white/10">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="h-3.5 w-56 rounded bg-light-800/60" />
          <div className="h-3.5 w-24 rounded bg-emerald-500/20" />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="size-9 rounded-full border border-white/10 bg-dark-200/80 shrink-0" />
            <div className="size-10 rounded-xl border border-primary-200/20 bg-primary-200/10 shrink-0" />
            <div className="h-7 w-52 sm:w-64 rounded-lg bg-light-800/80" />
          </div>

          <div className="flex items-center">
            <div className="size-8 rounded-full border border-light-800 bg-dark-300" />
            <div className="size-8 -ml-2.5 rounded-full border border-light-800 bg-dark-300" />
            <div className="size-8 -ml-2.5 rounded-full border border-light-800 bg-dark-300" />
            <div className="h-6 w-8 -ml-2 rounded-full border border-light-800 bg-dark-200" />
          </div>
        </div>
      </div>

      {/* Responsive 3-Breakpoint Live Call Workspace */}
      <div className="w-full workspace-grid-bg rounded-3xl p-1 sm:p-2">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_330px] gap-4 items-stretch">
          {/* LEFT COLUMN: LIVE CALL WORKSPACE */}
          <div className="flex flex-col gap-3.5 min-w-0">
            {/* Workspace Label + Inline Module Progress & Timer */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2">
                <div className="size-2 rounded-full bg-emerald-400/50" />
                <div className="h-3.5 w-36 rounded bg-light-800/80" />
                <div className="hidden sm:block h-3.5 w-44 rounded bg-light-800/50" />
              </div>
              <div className="flex items-center gap-2">
                <div className="hidden sm:block w-16 h-1.5 rounded-full bg-white/10" />
                <div className="h-6 w-16 rounded-full border border-white/10 bg-dark-200/80" />
              </div>
            </div>

            {/* Dual Cards (Desktop & Tablet: 2-col | Mobile: stacked) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4 items-stretch">
              {/* 1. AI Interviewer Card Skeleton */}
              <div className="rounded-2xl border border-violet-400/25 bg-gradient-to-b from-[#17162e] via-[#10121f] to-[#0b0d14] p-4 sm:p-5 flex flex-col justify-between gap-3 min-h-[270px] sm:min-h-[295px]">
                <div className="flex items-center justify-between gap-2">
                  <div className="h-6 w-28 rounded-full bg-violet-300/25" />
                  <div className="h-6 w-20 rounded-full border border-emerald-400/25 bg-emerald-500/10" />
                </div>

                {/* Center Orb + Bidirectional Waveform Bars Skeleton */}
                <div className="flex items-center justify-center gap-2 py-2 sm:py-3">
                  <div className="flex items-center gap-1">
                    <div className="w-[3px] h-4 rounded-full bg-violet-400/30" />
                    <div className="w-[3px] h-7 rounded-full bg-violet-400/40" />
                    <div className="w-[3px] h-10 rounded-full bg-indigo-400/40" />
                    <div className="w-[3px] h-6 rounded-full bg-indigo-400/30" />
                  </div>
                  <div className="size-24 sm:size-28 rounded-full border border-violet-400/30 bg-indigo-500/15 shrink-0" />
                  <div className="flex items-center gap-1">
                    <div className="w-[3px] h-6 rounded-full bg-cyan-400/30" />
                    <div className="w-[3px] h-10 rounded-full bg-cyan-400/40" />
                    <div className="w-[3px] h-7 rounded-full bg-teal-400/40" />
                    <div className="w-[3px] h-4 rounded-full bg-teal-400/30" />
                  </div>
                </div>

                <div className="flex flex-col items-center gap-1.5">
                  <div className="h-5 w-32 rounded bg-light-800/80" />
                  <div className="h-3.5 w-44 rounded bg-sky-400/20" />
                  <div className="h-3 w-52 rounded bg-light-800/40" />
                </div>
              </div>

              {/* 2. Candidate Card Skeleton */}
              <div className="rounded-2xl border border-white/10 bg-gradient-to-b from-[#151722] to-[#0b0d14] p-4 sm:p-5 flex flex-col justify-between gap-3.5 min-h-[270px] sm:min-h-[295px]">
                <div className="flex items-center justify-between gap-2">
                  <div className="h-6 w-24 rounded-full bg-emerald-300/25" />
                  <div className="h-6 w-32 rounded-full border border-white/10 bg-dark-200/90" />
                </div>

                {/* Framed Candidate Portrait Stage */}
                <div className="flex-1 min-h-[140px] sm:min-h-[156px] rounded-xl border border-white/10 bg-gradient-to-br from-[#1b1f31] via-[#121522] to-[#0d0f18] flex flex-col items-center justify-center gap-2.5 p-4">
                  <div className="size-20 sm:size-24 rounded-full bg-light-800/80 ring-2 ring-primary-200/15" />
                  <div className="h-4 w-24 rounded bg-light-800/70" />
                </div>

                {/* Segmented LED Mic Level Meter Skeleton */}
                <div className="flex flex-col gap-2">
                  <div className="w-full flex items-center gap-[3px] h-3.5">
                    {Array.from({ length: 24 }).map((_, idx) => (
                      <span
                        key={idx}
                        className="flex-1 h-full rounded-full bg-white/10"
                      />
                    ))}
                  </div>
                  <div className="h-3 w-36 rounded bg-light-800/50" />
                </div>
              </div>
            </div>

            {/* Tablet & Mobile Collapsible Transcript Skeleton */}
            <div className="lg:hidden rounded-2xl border border-white/10 bg-[#0E1018]/90 overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
                <div className="flex items-center gap-2">
                  <div className="size-2 rounded-full bg-light-600" />
                  <div className="h-3.5 w-28 rounded bg-light-800/80" />
                </div>
                <div className="size-6 rounded bg-light-800/50" />
              </div>
              <div className="px-4 py-6 flex flex-col items-center gap-2">
                <div className="h-3.5 w-32 rounded bg-light-800/70" />
                <div className="h-3 w-56 rounded bg-light-800/40" />
              </div>
            </div>

            {/* Decorative Waveform Divider Skeleton */}
            <div className="hidden md:flex items-center justify-center py-1">
              <div className="h-px w-48 bg-white/10" />
            </div>

            {/* 3-Button Control Dock Skeleton */}
            <div className="sticky bottom-0 z-30 -mx-4 sm:-mx-6 md:mx-0 px-3 sm:px-6 md:px-0 py-3 md:py-1 bg-[#08090D]/95 md:bg-transparent border-t border-white/10 md:border-0 flex flex-col items-center gap-2.5">
              <div className="w-full max-w-2xl grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5 sm:gap-3.5">
                <div className="h-12 rounded-xl border border-white/10 bg-[#12141E]/90" />
                <div className="h-12 w-32 sm:w-44 rounded-full border border-emerald-400/30 bg-emerald-500/20" />
                <div className="h-12 rounded-xl border border-white/10 bg-[#12141E]/90" />
              </div>
              <div className="h-3 w-72 max-w-full rounded bg-light-800/40" />
            </div>
          </div>

          {/* RIGHT COLUMN (lg+): FULL-HEIGHT LIVE TRANSCRIPT SIDEBAR */}
          <div className="hidden lg:flex flex-col rounded-2xl border border-white/10 bg-[#0E1018]/90 overflow-hidden h-full min-h-[420px] max-h-[540px]">
            <div className="flex items-center gap-2 px-4 py-3 border-b border-white/10">
              <div className="size-2 rounded-full bg-light-600" />
              <div className="h-3.5 w-28 rounded bg-light-800/80" />
            </div>
            <div className="flex-1 p-4 flex flex-col items-center justify-center gap-2">
              <div className="h-3.5 w-28 rounded bg-light-800/70" />
              <div className="h-3 w-48 rounded bg-light-800/40" />
              <div className="h-3 w-40 rounded bg-light-800/40" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
