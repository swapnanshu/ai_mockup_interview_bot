"use client";

import Link from "next/link";
import { RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { AttemptDoc } from "@/lib/schemas/scoring";

interface AttemptHistoryBarProps {
  interviewId: string;
  attempts: AttemptDoc[];
  selectedAttemptId: string;
}

const STALE_PENDING_THRESHOLD_MS = 90_000;

function isStalePending(attempt: AttemptDoc): boolean {
  if (attempt.status !== "in_progress" && attempt.status !== "scoring") {
    return false;
  }
  const refIso = attempt.endedAt || attempt.startedAt;
  if (!refIso) return false;
  const elapsedMs = Date.now() - new Date(refIso).getTime();
  return Number.isFinite(elapsedMs) && elapsedMs > STALE_PENDING_THRESHOLD_MS;
}

export default function AttemptHistoryBar({
  interviewId,
  attempts,
  selectedAttemptId,
}: AttemptHistoryBarProps) {
  if (attempts.length === 0) return null;

  // Sort oldest-to-newest for chronological attempt pills (#1, #2, ...)
  const chronological = [...attempts].sort(
    (a, b) => (a.attemptNumber ?? 0) - (b.attemptNumber ?? 0)
  );

  return (
    <div className="w-full max-w-full overflow-hidden flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-light-800 bg-dark-200/80 p-3.5 sm:p-4 no-print">
      <nav
        aria-label="Attempt history"
        className="flex items-center gap-2 overflow-x-auto w-full pb-1 sm:pb-0 min-w-0 flex-1"
      >
        <span className="text-xs font-medium uppercase tracking-wider text-light-400 mr-1 shrink-0">
          Attempts
        </span>
        {chronological.map((attempt, idx) => {
          const isSelected = attempt.id === selectedAttemptId;
          const score = attempt.feedback?.totalScore ?? null;

          // Compute score delta against previous ready attempt
          let delta: number | null = null;
          if (score !== null) {
            for (let prevIdx = idx - 1; prevIdx >= 0; prevIdx--) {
              const prevScore = chronological[prevIdx]?.feedback?.totalScore;
              if (typeof prevScore === "number") {
                delta = score - prevScore;
                break;
              }
            }
          }

          const stale = isStalePending(attempt);
          const statusLabel =
            attempt.status === "ready" && score !== null
              ? `${score}/100`
              : attempt.status === "incomplete" ||
                  (attempt.status === "in_progress" && stale)
                ? "Incomplete"
                : attempt.status === "failed"
                  ? "Failed"
                  : attempt.status === "scoring" && stale
                    ? "Timed Out"
                    : "Scoring...";

          return (
            <Link
              key={attempt.id}
              href={`/interview/${interviewId}/feedback?attemptId=${attempt.id}`}
              aria-current={isSelected ? "page" : undefined}
              className={`inline-flex shrink-0 whitespace-nowrap items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                isSelected
                  ? "border-primary-200 bg-primary-200/15 text-primary-100"
                  : "border-light-800 bg-dark-300 text-light-100 hover:border-light-600"
              }`}
            >
              <span>Attempt #{attempt.attemptNumber}</span>
              <span className="text-light-400" aria-hidden="true">
                ·
              </span>
              <span
                className={
                  attempt.status === "ready"
                    ? "text-primary-200 font-semibold"
                    : attempt.status === "failed"
                      ? "text-destructive-100"
                      : stale || attempt.status === "incomplete"
                        ? "text-amber-300"
                        : "text-light-400"
                }
              >
                {statusLabel}
              </span>
              {delta !== null && delta !== 0 && (
                <span
                  className={`text-[11px] font-semibold ${
                    delta > 0 ? "text-success-100" : "text-destructive-100"
                  }`}
                >
                  {delta > 0 ? `+${delta}` : delta}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <Button asChild className="btn-primary text-xs px-4 shrink-0 w-full sm:w-fit">
        <Link
          href={`/interview/${interviewId}`}
          className="inline-flex items-center justify-center gap-1.5"
        >
          <RotateCcw className="size-3.5" aria-hidden="true" />
          Retake Interview
        </Link>
      </Button>
    </div>
  );
}
