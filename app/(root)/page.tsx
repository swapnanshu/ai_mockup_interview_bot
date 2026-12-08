import Link from "next/link";
import React from "react";
import {
  Award,
  BarChart3,
  CheckCircle2,
  Mic,
  Plus,
  Sparkles,
  Target,
} from "lucide-react";

import CuratedTrackGrid from "@/app/components/CuratedTrackGrid";
import {
  DashboardInterviewList,
  type DashboardInterviewItem,
} from "@/app/components/DashboardInterviewList";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/actions/auth.actions";
import {
  getAttemptsByUserId,
  getInterviewsByUserId,
} from "@/lib/actions/general.actions";
import type { AttemptDoc, HireBarBand } from "@/lib/schemas/scoring";

type V1InterviewRecord = Interview & {
  setupMode?: "tailored" | "curated";
  trackId?: string;
  durationPreset?: "quick_drill" | "full_mock";
  interviewType?: "technical" | "behavioral" | "mixed";
};

const BAND_RANK: Record<HireBarBand, number> = {
  "Strong Hire": 4,
  "Meets Bar": 3,
  Borderline: 2,
  "Below Bar": 1,
};

const HomePage = async () => {
  const user = await getCurrentUser();
  const [userInterviews, allAttempts] = user?.id
    ? await Promise.all([
        getInterviewsByUserId(user.id) as Promise<V1InterviewRecord[] | null>,
        getAttemptsByUserId(user.id),
      ])
    : [[], []];

  // Group attempts by interviewId in memory (zero N+1 Firestore queries)
  const attemptsByInterview = new Map<string, AttemptDoc[]>();
  for (const attempt of allAttempts) {
    const list = attemptsByInterview.get(attempt.interviewId) ?? [];
    list.push(attempt);
    attemptsByInterview.set(attempt.interviewId, list);
  }

  // Aggregate Readiness Snapshot metrics across all scored attempts
  const scoredAttempts = allAttempts.filter(
    (a) => a.status === "ready" && typeof a.feedback?.totalScore === "number"
  );
  const totalAttempts = allAttempts.length;
  const averageScore =
    scoredAttempts.length > 0
      ? Math.round(
          scoredAttempts.reduce(
            (sum, a) => sum + (a.feedback?.totalScore ?? 0),
            0
          ) / scoredAttempts.length
        )
      : null;

  let bestBand: HireBarBand | null = null;
  for (const a of scoredAttempts) {
    const band = a.feedback?.overallBand;
    if (band && (!bestBand || BAND_RANK[band] > BAND_RANK[bestBand])) {
      bestBand = band;
    }
  }

  const interviewItems: DashboardInterviewItem[] = (userInterviews ?? []).map(
    (interview) => {
      const attempts = attemptsByInterview.get(interview.id) ?? [];
      const sorted = [...attempts].sort(
        (a, b) => (b.attemptNumber ?? 0) - (a.attemptNumber ?? 0)
      );
      const latest =
        sorted.find((a) => a.status === "ready" && a.feedback) ??
        sorted[0] ??
        null;

      return {
        id: interview.id,
        role: interview.role,
        type: interview.interviewType || interview.type,
        techstack: interview.techstack || [],
        createdAt: interview.createdAt,
        setupMode: interview.setupMode,
        trackId: interview.trackId,
        durationPreset: interview.durationPreset,
        interviewType: interview.interviewType,
        level: interview.level,
        attemptCount: sorted.length,
        latestAttempt: latest
          ? {
              id: latest.id,
              attemptNumber: latest.attemptNumber,
              status: latest.status,
              startedAt: latest.startedAt,
              feedback: latest.feedback
                ? {
                    totalScore: latest.feedback.totalScore,
                    overallBand: latest.feedback.overallBand,
                    finalAssessment: latest.feedback.finalAssessment,
                  }
                : undefined,
            }
          : null,
      };
    }
  );

  const firstName = user?.name?.trim().split(/\s+/)[0] || "Candidate";

  return (
    <>
      {/* Compact Command Hero + Readiness Snapshot */}
      <section className="card-cta flex-col lg:flex-row gap-6 lg:gap-10 border border-primary-200/15">
        <div className="flex flex-col gap-4 flex-1 min-w-0">
          <div className="inline-flex items-center gap-2 w-fit rounded-full border border-primary-200/25 bg-primary-200/10 px-3 py-1 text-xs font-medium text-primary-100">
            <Sparkles className="size-3.5" aria-hidden="true" />
            <span>Voice-First AI Interview Coach</span>
          </div>

          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-semibold text-white leading-tight">
            Ready for your next mock interview, {firstName}?
          </h1>

          <p className="text-sm sm:text-base text-light-400 max-w-xl">
            Run a tailored job-description session or a curated engineering track
            with real-time voice probing and evidence-backed 6-zone scoring.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button asChild className="btn-primary max-sm:w-full">
              <Link href="/interview">
                <Plus className="size-4 mr-1.5" aria-hidden="true" />
                Create Mock Interview
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              className="btn-secondary border border-light-800 max-sm:w-full"
            >
              <Link href="/interview?mode=curated">Browse Role Tracks</Link>
            </Button>
          </div>
        </div>

        {/* Readiness Snapshot (returning users) or 3-Step Workflow (first-time users) */}
        <div className="w-full lg:w-[340px] shrink-0 rounded-2xl border border-light-800 bg-dark-200/60 p-5">
          {scoredAttempts.length > 0 ? (
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-light-400">
                  Readiness Snapshot
                </span>
                <BarChart3
                  className="size-4 text-primary-200"
                  aria-hidden="true"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-light-800 bg-dark-300/70 p-3">
                  <p className="text-xs text-light-400">Avg. Score</p>
                  <p className="text-2xl font-bold text-white mt-0.5">
                    {averageScore}
                    <span className="text-xs font-normal text-light-400">
                      /100
                    </span>
                  </p>
                </div>
                <div className="rounded-xl border border-light-800 bg-dark-300/70 p-3">
                  <p className="text-xs text-light-400">Total Attempts</p>
                  <p className="text-2xl font-bold text-white mt-0.5">
                    {totalAttempts}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-primary-200/20 bg-primary-200/10 px-3.5 py-2.5">
                <span className="inline-flex items-center gap-1.5 text-xs text-light-100">
                  <Award className="size-4 text-primary-200" aria-hidden="true" />
                  Best Hire-Bar Band
                </span>
                <span className="text-xs font-semibold text-primary-100">
                  {bestBand ?? "Pending"}
                </span>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-light-400">
                How It Works
              </span>
              <ol className="space-y-3 text-sm">
                <li className="flex items-start gap-2.5">
                  <Target
                    className="size-4 shrink-0 text-primary-200 mt-0.5"
                    aria-hidden="true"
                  />
                  <span className="text-light-100">
                    <strong className="text-white">1. Set your target</strong> —
                    paste a JD or pick a curated track.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Mic
                    className="size-4 shrink-0 text-primary-200 mt-0.5"
                    aria-hidden="true"
                  />
                  <span className="text-light-100">
                    <strong className="text-white">2. Practice live</strong> —
                    speak naturally with adaptive follow-up probes.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2
                    className="size-4 shrink-0 text-primary-200 mt-0.5"
                    aria-hidden="true"
                  />
                  <span className="text-light-100">
                    <strong className="text-white">3. Review scorecard</strong> —
                    get quote-backed 6-zone coaching.
                  </span>
                </li>
              </ol>
            </div>
          )}
        </div>
      </section>

      {/* Your Interviews with Search & Filter */}
      <section className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2>Your Interviews</h2>
            <p className="text-sm text-light-400 mt-1">
              Resume practice sessions, compare retakes, or review 6-zone reports.
            </p>
          </div>
        </div>

        <DashboardInterviewList interviews={interviewItems} />
      </section>

      {/* Curated Role Tracks */}
      <section className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2>Curated Role Tracks</h2>
            <p className="text-sm text-light-400 mt-1">
              Quick-launch structured engineering interviews calibrated by
              seniority.
            </p>
          </div>
          <Link
            href="/interview?mode=curated"
            className="text-sm font-medium text-primary-200 hover:underline"
          >
            Customize track →
          </Link>
        </div>

        <CuratedTrackGrid mode="quick-launch" />
      </section>
    </>
  );
};

export default HomePage;
