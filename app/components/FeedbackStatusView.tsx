"use client";

import dayjs from "dayjs";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import type { CompetencyModule, DurationPreset, InterviewType, SeniorityLevel } from "@/lib/schemas/interview";
import type { AttemptDoc, HireBarBand } from "@/lib/schemas/scoring";
import TranscriptViewer from "./TranscriptViewer";
import ZoneScoreCard from "./ZoneScoreCard";

interface FeedbackStatusViewProps {
  interviewId: string;
  role: string;
  level: SeniorityLevel | string;
  interviewType: InterviewType | string;
  durationPreset: DurationPreset | string;
  modules: CompetencyModule[];
  initialAttempt: AttemptDoc;
}

function overallBandStyle(band: HireBarBand): string {
  switch (band) {
    case "Strong Hire":
      return "border-success-100/50 bg-success-100/15 text-success-100";
    case "Meets Bar":
      return "border-primary-200/50 bg-primary-200/15 text-primary-200";
    case "Borderline":
      return "border-amber-400/50 bg-amber-400/15 text-amber-300";
    case "Below Bar":
      return "border-destructive-100/50 bg-destructive-100/15 text-destructive-100";
  }
}

function formatDuration(sec?: number): string {
  if (!sec || sec <= 0) return "0:00";
  const mins = Math.floor(sec / 60);
  const rem = Math.round(sec % 60);
  return `${mins}:${String(rem).padStart(2, "0")}`;
}

export default function FeedbackStatusView({
  interviewId,
  role,
  level,
  interviewType,
  durationPreset,
  modules,
  initialAttempt,
}: FeedbackStatusViewProps) {
  const [attempt, setAttempt] = useState<AttemptDoc>(initialAttempt);
  const [activeTurnId, setActiveTurnId] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);

  // Sync when user switches attempt via AttemptHistoryBar
  useEffect(() => {
    setAttempt(initialAttempt);
    setActiveTurnId(null);
    setRetryError(null);
  }, [initialAttempt]);

  // Poll every 2s while attempt is in_progress or scoring
  useEffect(() => {
    if (attempt.status !== "in_progress" && attempt.status !== "scoring") {
      return;
    }

    let cancelled = false;
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/attempts/${encodeURIComponent(attempt.id)}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const updated = (await res.json()) as AttemptDoc;
        if (!cancelled && updated?.id) {
          setAttempt(updated);
        }
      } catch {
        // Ignore transient network errors while polling
      }
    }, 2000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [attempt.id, attempt.status]);

  async function handleRetryScoring() {
    setRetrying(true);
    setRetryError(null);
    try {
      const res = await fetch(
        `/api/attempts/${encodeURIComponent(attempt.id)}/retry-scoring`,
        { method: "POST" },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok && data?.status !== "failed") {
        setRetryError(data?.error || "Failed to retry scoring.");
      }

      // Refresh attempt doc
      const attemptRes = await fetch(
        `/api/attempts/${encodeURIComponent(attempt.id)}`,
        { cache: "no-store" },
      );
      if (attemptRes.ok) {
        const refreshed = (await attemptRes.json()) as AttemptDoc;
        setAttempt(refreshed);
      }
    } catch (err) {
      setRetryError(err instanceof Error ? err.message : "Network error");
    } finally {
      setRetrying(false);
    }
  }

  // ── 1. Polling / In-Progress / Scoring State ──────────────────────────
  if (attempt.status === "in_progress" || attempt.status === "scoring") {
    const isScoring = attempt.status === "scoring";
    return (
      <div className="rounded-2xl border border-light-800 bg-dark-200/80 p-8 text-center flex flex-col items-center gap-4">
        <Loader2 className="size-10 animate-spin text-primary-200" />
        <div className="flex flex-col gap-1">
          <h2 className="text-2xl font-semibold text-white">
            {isScoring
              ? "Analyzing Your Interview..."
              : "Finalizing Session Transcript..."}
          </h2>
          <p className="text-sm text-light-400 max-w-md mx-auto">
            {isScoring
              ? "Evaluating all 6 assessment zones, verifying verbatim transcript quotes, and calibrating against your target role."
              : "Waiting for the voice worker to flush the final transcript checkpoint."}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 mt-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-success-100/40 bg-success-100/10 px-3 py-1 text-success-100">
            <CheckCircle2 className="size-3.5" />
            Session Recorded
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 ${
              isScoring
                ? "border-primary-200 bg-primary-200/15 text-primary-200"
                : "border-light-800 bg-dark-300 text-light-400"
            }`}
          >
            <Loader2 className="size-3.5 animate-spin" />
            6-Zone Scoring & Quote Verification
          </span>
        </div>
      </div>
    );
  }

  // ── 2. Incomplete Attempt State ───────────────────────────────────────
  if (attempt.status === "incomplete") {
    return (
      <div className="flex flex-col gap-6">
        <div className="rounded-2xl border border-amber-400/30 bg-dark-200/80 p-8 flex flex-col items-center text-center gap-4">
          <div className="rounded-full bg-amber-400/15 p-3 text-amber-300">
            <Clock className="size-8" />
          </div>
          <div className="flex flex-col gap-1.5 max-w-lg">
            <h2 className="text-2xl font-semibold text-white">
              Incomplete Attempt
            </h2>
            <p className="text-sm text-light-100/90 leading-relaxed">
              This session ended before enough evidence was gathered (under 60
              seconds or fewer than 2 substantive answers). To protect scoring
              accuracy, no numeric scores were generated.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 mt-2">
            <Button asChild className="btn-primary">
              <Link
                href={`/interview/${interviewId}`}
                className="inline-flex items-center gap-2"
              >
                <RotateCcw className="size-4" />
                Retake Interview
              </Link>
            </Button>
            <Button asChild variant="outline" className="btn-secondary">
              <Link href="/">Back to Dashboard</Link>
            </Button>
          </div>
        </div>

        {attempt.transcript?.length > 0 && (
          <TranscriptViewer
            transcript={attempt.transcript}
            modules={modules}
            nudges={attempt.nudges}
          />
        )}
      </div>
    );
  }

  // ── 3. Failed Scoring State ───────────────────────────────────────────
  if (attempt.status === "failed" || !attempt.feedback) {
    return (
      <div className="flex flex-col gap-6">
        <div className="rounded-2xl border border-destructive-100/40 bg-dark-200/80 p-8 flex flex-col items-center text-center gap-4">
          <div className="rounded-full bg-destructive-100/15 p-3 text-destructive-100">
            <AlertTriangle className="size-8" />
          </div>
          <div className="flex flex-col gap-1.5 max-w-lg">
            <h2 className="text-2xl font-semibold text-white">
              Scoring Failed
            </h2>
            <p className="text-sm text-light-100/90">
              Your transcript is safely preserved, but the scoring call
              encountered an error.
            </p>
            {(attempt.scoringError || retryError) && (
              <p className="mt-1 rounded-lg bg-dark-300 px-3 py-2 font-mono text-xs text-destructive-100">
                {retryError || attempt.scoringError}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 mt-2">
            <Button
              onClick={handleRetryScoring}
              disabled={retrying}
              className="btn-primary inline-flex items-center gap-2"
            >
              {retrying ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <RefreshCw className="size-4" />
              )}
              {retrying ? "Retrying Scoring..." : "Retry Scoring"}
            </Button>
            <Button asChild variant="outline" className="btn-secondary">
              <Link href="/">Back to Dashboard</Link>
            </Button>
          </div>
        </div>

        {attempt.transcript?.length > 0 && (
          <TranscriptViewer
            transcript={attempt.transcript}
            modules={modules}
            nudges={attempt.nudges}
          />
        )}
      </div>
    );
  }

  // ── 4. Ready Feedback Report ──────────────────────────────────────────
  const { feedback } = attempt;

  return (
    <div className="flex flex-col gap-8">
      {/* Summary Header Card */}
      <div className="rounded-2xl border border-light-800 bg-dark-200/80 p-6 flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="rounded-full bg-dark-300 border border-light-800 px-2.5 py-0.5 text-xs font-medium text-light-100 capitalize">
                {level}
              </span>
              <span className="rounded-full bg-dark-300 border border-light-800 px-2.5 py-0.5 text-xs font-medium text-primary-200 capitalize">
                {interviewType}
              </span>
              <span className="rounded-full bg-dark-300 border border-light-800 px-2.5 py-0.5 text-xs font-medium text-light-400">
                {durationPreset === "full_mock" ? "Full Mock" : "Quick Drill"}
              </span>
            </div>
            <h1 className="text-3xl font-bold text-white capitalize">
              {role} Interview — Attempt #{attempt.attemptNumber}
            </h1>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right">
              <p className="text-xs uppercase tracking-wider text-light-400">
                Weighted Score
              </p>
              <div className="flex items-baseline gap-1">
                <span className="text-4xl font-bold text-primary-200">
                  {feedback.totalScore}
                </span>
                <span className="text-sm text-light-400">/100</span>
              </div>
            </div>
            <span
              className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${overallBandStyle(
                feedback.overallBand,
              )}`}
            >
              {feedback.overallBand}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-5 text-xs text-light-400 border-t border-light-800 pt-4">
          <div className="flex items-center gap-1.5">
            <Image src="/calendar.svg" width={16} height={16} alt="date" />
            <span>
              {dayjs(feedback.scoredAt || attempt.startedAt).format(
                "MMM D, YYYY h:mm A",
              )}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Clock className="size-4 text-light-400" />
            <span>Duration: {formatDuration(attempt.durationSec)}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="size-4 text-success-100" />
            <span>
              Quotes verified against persisted transcript
              {feedback.unverifiedQuotesDropped > 0
                ? ` (${feedback.unverifiedQuotesDropped} unverified dropped)`
                : ""}
            </span>
          </div>
        </div>

        <p className="text-sm leading-relaxed text-light-100">
          {feedback.finalAssessment}
        </p>
      </div>

      {/* Strengths & Areas for Improvement */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-light-800 bg-dark-200/70 p-5 flex flex-col gap-3">
          <h3 className="text-lg font-semibold text-success-100 flex items-center gap-2">
            <CheckCircle2 className="size-5" />
            Key Strengths
          </h3>
          <ul className="flex flex-col gap-2 text-sm text-light-100">
            {feedback.strengths.map((s, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="text-success-100 mt-1">•</span>
                <span>{s}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl border border-light-800 bg-dark-200/70 p-5 flex flex-col gap-3">
          <h3 className="text-lg font-semibold text-amber-300 flex items-center gap-2">
            <TrendingUp className="size-5" />
            Areas for Improvement
          </h3>
          <ul className="flex flex-col gap-2 text-sm text-light-100">
            {feedback.areasForImprovement.map((area, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="text-amber-300 mt-1">•</span>
                <span>{area}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Canonical 6 Assessment Zones */}
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-semibold text-white">
            6-Zone Assessment Breakdown
          </h2>
          <span className="text-xs text-light-400">
            Click any Evidence Quote to jump to the exact turn below
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {feedback.zoneScores.map((zone) => (
            <ZoneScoreCard
              key={zone.name}
              zone={zone}
              activeTurnId={activeTurnId}
              onSelectQuote={(turnId) => setActiveTurnId(turnId)}
            />
          ))}
        </div>
      </div>

      {/* Turn-Indexed Transcript */}
      <TranscriptViewer
        transcript={attempt.transcript}
        modules={modules}
        nudges={attempt.nudges}
        activeTurnId={activeTurnId}
      />

      {/* Footer Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6">
        <Button asChild variant="outline" className="btn-secondary">
          <Link href="/">Back to Dashboard</Link>
        </Button>
        <Button asChild className="btn-primary">
          <Link href={`/interview/${interviewId}`}>Retake Interview</Link>
        </Button>
      </div>
    </div>
  );
}
