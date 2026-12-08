import dayjs from "dayjs";
import Link from "next/link";
import React from "react";
import { Calendar, Star } from "lucide-react";

import { Button } from "@/components/ui/button";
import { InterviewBadge } from "@/app/components/InterviewBadge";
import { TechStackIcons } from "@/app/components/TechStackIcons";

export interface InterviewAttemptSummary {
  id: string;
  attemptNumber: number;
  status: string;
  startedAt?: string;
  feedback?: {
    totalScore?: number;
    overallBand?: string;
    finalAssessment?: string;
  };
}

interface V1InterviewCardProps extends InterviewCardProps {
  setupMode?: "tailored" | "curated";
  trackId?: string;
  durationPreset?: "quick_drill" | "full_mock";
  interviewType?: "technical" | "behavioral" | "mixed";
  level?: string;
  attemptCount?: number;
  latestAttempt?: InterviewAttemptSummary | null;
}

const InterviewCard = ({
  id,
  role,
  type,
  techstack,
  createdAt,
  setupMode,
  trackId,
  durationPreset,
  interviewType,
  level,
  attemptCount = 0,
  latestAttempt = null,
}: V1InterviewCardProps) => {
  const displayType = interviewType || type || "mixed";
  const normalizedType = /mix/gi.test(displayType)
    ? "Mixed"
    : displayType.charAt(0).toUpperCase() + displayType.slice(1);

  const durationLabel =
    durationPreset === "full_mock"
      ? "Full Mock"
      : durationPreset === "quick_drill"
        ? "Quick Drill"
        : null;

  const setupLabel =
    setupMode === "tailored"
      ? "Tailored"
      : setupMode === "curated"
        ? "Curated"
        : null;

  const score = latestAttempt?.feedback?.totalScore ?? null;
  const band = latestAttempt?.feedback?.overallBand ?? null;
  const assessmentText =
    latestAttempt?.feedback?.finalAssessment ??
    "Take this interview to receive evidence-backed 6-zone feedback.";

  const hasReport = Boolean(latestAttempt?.feedback);
  const reportHref = latestAttempt?.feedback
    ? `/interview/${id}/feedback?attemptId=${latestAttempt.id}`
    : `/interview/${id}/feedback`;

  const formattedDate = dayjs(
    latestAttempt?.startedAt || createdAt || Date.now()
  ).format("MMM D, YYYY");

  return (
    <article className="card-border w-full h-full">
      <div className="card-interview h-full gap-6">
        <div className="flex flex-col gap-3">
          {/* Top Row: Apt Medallion + Type Pill */}
          <div className="flex items-start justify-between gap-3">
            <InterviewBadge
              setupMode={setupMode}
              trackId={trackId}
              role={role}
              techstack={techstack}
              interviewType={displayType}
              size="md"
            />
            <span className="rounded-full border border-light-800 bg-dark-300/90 px-3 py-1 text-xs font-semibold text-primary-100 capitalize">
              {normalizedType}
            </span>
          </div>

          {/* Role Title */}
          <h3 className="text-xl font-semibold text-white capitalize leading-snug mt-1">
            {role} Interview
          </h3>

          {/* Metadata Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {setupLabel && (
              <span className="rounded-full bg-primary-200/10 border border-primary-200/25 px-2.5 py-0.5 text-xs font-medium text-primary-100">
                {setupLabel}
              </span>
            )}
            {durationLabel && (
              <span className="rounded-full bg-dark-300 border border-light-800 px-2.5 py-0.5 text-xs font-medium text-light-100">
                {durationLabel}
              </span>
            )}
            {level && (
              <span className="rounded-full bg-dark-300 border border-light-800 px-2.5 py-0.5 text-xs font-medium text-light-400 capitalize">
                {level}
              </span>
            )}
            {attemptCount > 0 && (
              <span className="rounded-full bg-emerald-500/15 border border-emerald-400/25 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
                {attemptCount} {attemptCount === 1 ? "attempt" : "attempts"}
              </span>
            )}
          </div>

          {/* Date & Score Row */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-light-400 pt-1">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="size-3.5 text-light-400" aria-hidden="true" />
              <span>{formattedDate}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-light-100">
              <Star className="size-3.5 text-primary-200" aria-hidden="true" />
              <span>
                {score !== null ? `${score}/100` : "---/100"}
                {band ? ` · ${band}` : ""}
              </span>
            </span>
          </div>

          {/* Summary Copy */}
          <p className="line-clamp-2 text-sm text-light-400 leading-relaxed">
            {assessmentText}
          </p>
        </div>

        {/* Footer: Tech Stack + Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-light-800/70">
          <TechStackIcons techStack={techstack} />
          <div className="flex items-center gap-2 ml-auto">
            {hasReport ? (
              <>
                <Button
                  asChild
                  variant="outline"
                  className="btn-secondary text-xs px-3.5 border border-light-800"
                >
                  <Link href={`/interview/${id}`}>Retake</Link>
                </Button>
                <Button asChild className="btn-primary text-xs px-4">
                  <Link href={reportHref}>Report</Link>
                </Button>
              </>
            ) : (
              <Button asChild className="btn-primary text-xs px-4">
                <Link href={`/interview/${id}`}>Start Interview</Link>
              </Button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
};

export default InterviewCard;
