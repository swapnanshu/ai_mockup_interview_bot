"use client";

import { useEffect, useState } from "react";
import { MessageSquareText } from "lucide-react";

import type { CompetencyModule } from "@/lib/schemas/interview";
import type { LoggedNudge, Turn } from "@/lib/schemas/scoring";

interface TranscriptViewerProps {
  transcript: Turn[];
  modules?: CompetencyModule[];
  nudges?: LoggedNudge[];
  activeTurnId?: string | null;
}

function formatTimestamp(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function TranscriptViewer({
  transcript,
  modules = [],
  nudges = [],
  activeTurnId,
}: TranscriptViewerProps) {
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  useEffect(() => {
    if (!activeTurnId) return;
    const el = document.getElementById(`turn-${activeTurnId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.focus({ preventScroll: true });
      setLiveAnnouncement(`Jumped to transcript turn ${activeTurnId}.`);
    }
  }, [activeTurnId]);

  if (!transcript || transcript.length === 0) {
    return (
      <section
        aria-labelledby="transcript-heading"
        className="rounded-2xl border border-light-800 bg-dark-200/60 p-6 text-center text-sm text-light-400"
      >
        <h2 id="transcript-heading" className="sr-only">
          Turn-Indexed Transcript
        </h2>
        No transcript turns were recorded for this attempt.
      </section>
    );
  }

  const moduleTitles = new Map(modules.map((m) => [m.id, m.title]));
  const nudgesByTurnId = new Map(nudges.map((n) => [n.turnId, n]));

  // Group consecutive/same-module turns while preserving order
  const groups: Array<{ moduleId: string; title: string; turns: Turn[] }> = [];
  for (const turn of transcript) {
    const modId = turn.moduleId || "general";
    const lastGroup = groups[groups.length - 1];
    if (lastGroup && lastGroup.moduleId === modId) {
      lastGroup.turns.push(turn);
    } else {
      groups.push({
        moduleId: modId,
        title: moduleTitles.get(modId) ?? `Module ${modId}`,
        turns: [turn],
      });
    }
  }

  return (
    <section
      aria-labelledby="transcript-heading"
      className="rounded-2xl border border-light-800 bg-dark-200/70 p-4 sm:p-5 flex flex-col gap-5"
    >
      <span className="sr-only" role="status" aria-live="polite">
        {liveAnnouncement}
      </span>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquareText
            className="size-5 text-primary-200 shrink-0"
            aria-hidden="true"
          />
          <h2 id="transcript-heading" className="text-lg font-semibold text-white">
            Turn-Indexed Transcript
          </h2>
        </div>
        <span className="text-xs text-light-400">
          {transcript.length} {transcript.length === 1 ? "turn" : "turns"}
        </span>
      </div>

      <div className="flex flex-col gap-6">
        {groups.map((group, groupIdx) => (
          <div
            key={`${group.moduleId}-${groupIdx}`}
            className="flex flex-col gap-2.5"
          >
            <div className="flex flex-wrap items-center gap-2 border-b border-light-800 pb-1.5">
              <span className="rounded bg-dark-300 px-2 py-0.5 font-mono text-[11px] text-primary-200 shrink-0">
                {group.moduleId}
              </span>
              <span className="text-sm font-medium text-light-100 break-words">
                {group.title}
              </span>
            </div>

            <div className="flex flex-col gap-2">
              {group.turns.map((turn) => {
                const isActive = activeTurnId === turn.turnId;
                const isUser = turn.role === "user";
                const nudge = nudgesByTurnId.get(turn.turnId);

                return (
                  <div
                    key={turn.turnId}
                    id={`turn-${turn.turnId}`}
                    tabIndex={-1}
                    className={`rounded-xl border p-3.5 transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-200 ${
                      isActive
                        ? "border-primary-200 bg-primary-200/15 ring-2 ring-primary-200/60"
                        : isUser
                          ? "border-light-800 bg-dark-300/80"
                          : "border-light-800/60 bg-dark-100/50"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-xs font-semibold ${
                            isUser ? "text-primary-200" : "text-light-400"
                          }`}
                        >
                          {isUser ? "Candidate" : "AI Interviewer"}
                        </span>
                        <span className="rounded bg-dark-200 px-1.5 py-0.5 font-mono text-[10px] text-light-400">
                          {turn.turnId}
                        </span>
                        {nudge && (
                          <span
                            title={nudge.reason}
                            className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-medium text-amber-300"
                          >
                            Directional Nudge Logged
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-[11px] text-light-400 shrink-0">
                        {formatTimestamp(turn.timestampMs)}
                      </span>
                    </div>
                    <p className="text-sm leading-relaxed text-light-100 break-words">
                      {turn.content}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
