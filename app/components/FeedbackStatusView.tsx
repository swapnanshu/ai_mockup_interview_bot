"use client";

import dayjs from "dayjs";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  Printer,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { BRAND } from "@/constants/brand";
import { ApiFetchError, apiFetch } from "@/lib/http/apiFetch";
import { toFriendlyError } from "@/lib/errors/userFriendlyError";
import type {
  CompetencyModule,
  DurationPreset,
  InterviewType,
  SeniorityLevel,
} from "@/lib/schemas/interview";
import type { AttemptDoc, HireBarBand } from "@/lib/schemas/scoring";
import TranscriptViewer from "./TranscriptViewer";
import ZoneOverviewChart from "./ZoneOverviewChart";
import ZoneScoreCard from "./ZoneScoreCard";

const POLL_INTERVAL_MS = 2000;
const MAX_POLL_TICKS = 45; // 90 seconds safeguard
const STALE_PENDING_THRESHOLD_MS = 90_000;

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

function isAttemptStalePending(attempt: AttemptDoc): boolean {
  if (attempt.status !== "in_progress" && attempt.status !== "scoring") {
    return false;
  }
  const referenceIso = attempt.endedAt || attempt.startedAt;
  if (!referenceIso) return false;
  const elapsedMs = Date.now() - new Date(referenceIso).getTime();
  return Number.isFinite(elapsedMs) && elapsedMs > STALE_PENDING_THRESHOLD_MS;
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
  const [checkingOnce, setCheckingOnce] = useState(false);
  const [retryFriendlyMessage, setRetryFriendlyMessage] = useState<
    string | null
  >(null);
  const [pollTimedOut, setPollTimedOut] = useState<boolean>(() =>
    isAttemptStalePending(initialAttempt)
  );
  const [pollCycle, setPollCycle] = useState(0);

  // Sync when user switches attempt via AttemptHistoryBar
  useEffect(() => {
    setAttempt(initialAttempt);
    setActiveTurnId(null);
    setRetryFriendlyMessage(null);
    setPollTimedOut(isAttemptStalePending(initialAttempt));
    setPollCycle((c) => c + 1);
  }, [initialAttempt]);

  const fetchLatestAttempt = useCallback(
    async (attemptId: string): Promise<AttemptDoc | null> => {
      try {
        const updated = await apiFetch<AttemptDoc>(
          `/api/attempts/${encodeURIComponent(attemptId)}`,
          { cache: "no-store", context: "scoring" }
        );
        if (updated?.id) {
          setAttempt(updated);
          if (updated.status !== "in_progress" && updated.status !== "scoring") {
            setPollTimedOut(false);
          }
          return updated;
        }
        return null;
      } catch (err) {
        if (err instanceof ApiFetchError && err.status === 401) {
          return null;
        }
        // Ignore transient network errors while polling
        return null;
      }
    },
    []
  );

  // Poll every 2s while attempt is in_progress or scoring, up to 45 ticks (90s)
  useEffect(() => {
    if (
      (attempt.status !== "in_progress" && attempt.status !== "scoring") ||
      pollTimedOut
    ) {
      return;
    }

    let cancelled = false;
    let ticks = 0;

    const interval = setInterval(async () => {
      ticks += 1;
      if (ticks >= MAX_POLL_TICKS) {
        clearInterval(interval);
        if (!cancelled) {
          setPollTimedOut(true);
        }
        return;
      }

      if (!cancelled) {
        await fetchLatestAttempt(attempt.id);
      }
    }, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [attempt.id, attempt.status, fetchLatestAttempt, pollCycle, pollTimedOut]);

  async function handleCheckAgain() {
    setCheckingOnce(true);
    setRetryFriendlyMessage(null);
    try {
      const updated = await fetchLatestAttempt(attempt.id);
      if (
        updated &&
        (updated.status === "in_progress" || updated.status === "scoring") &&
        isAttemptStalePending(updated)
      ) {
        setPollTimedOut(true);
        setRetryFriendlyMessage(
          updated.status === "scoring"
            ? "Still waiting on scoring to complete. You can try Retry Scoring or start a fresh retake below."
            : "No final transcript was received for this session (it may have ended too early). Start a fresh retake below to get scored feedback."
        );
      } else if (
        updated &&
        (updated.status === "in_progress" || updated.status === "scoring")
      ) {
        setPollTimedOut(false);
        setPollCycle((c) => c + 1);
      }
    } finally {
      setCheckingOnce(false);
    }
  }

  async function handleRetryScoring() {
    setRetrying(true);
    setRetryFriendlyMessage(null);
    try {
      await apiFetch(
        `/api/attempts/${encodeURIComponent(attempt.id)}/retry-scoring`,
        { method: "POST", context: "scoring" }
      );
      setPollTimedOut(false);
      setPollCycle((c) => c + 1);
    } catch (err) {
      if (err instanceof ApiFetchError && err.status === 401) {
        return;
      }
      const friendly =
        err instanceof ApiFetchError
          ? err.friendly
          : toFriendlyError(err, "scoring");
      setRetryFriendlyMessage(friendly.message);
    } finally {
      await fetchLatestAttempt(attempt.id);
      setRetrying(false);
    }
  }

  // ── 1. Polling / In-Progress / Scoring State (with 90s timeout safeguard) ──
  if (attempt.status === "in_progress" || attempt.status === "scoring") {
    const isScoring = attempt.status === "scoring";

    if (pollTimedOut) {
      return (
        <div className="flex flex-col gap-6" aria-live="polite">
          <div
            className="rounded-2xl border border-amber-400/30 bg-dark-200/80 p-6 sm:p-8 text-center flex flex-col items-center gap-4"
            data-testid="polling-timeout-card"
          >
            <div
              className="rounded-full bg-amber-400/15 p-3 text-amber-300"
              aria-hidden="true"
            >
              <Clock className="size-8" />
            </div>
            <div className="flex flex-col gap-1.5 max-w-lg">
              <h1 className="text-xl sm:text-2xl font-semibold text-white">
                Scoring is taking longer than expected
              </h1>
              <p className="text-sm text-light-400 leading-relaxed">
                {isScoring
                  ? "Your transcript is safely saved, but scoring hasn't finished yet. Check again or trigger a fresh scoring pass below."
                  : "We haven't received the final session checkpoint yet. If this call ended very early, you can check again or start a fresh retake."}
              </p>
              {retryFriendlyMessage && (
                <p
                  role="alert"
                  className="mt-1 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-100"
                >
                  {retryFriendlyMessage}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <Button
                type="button"
                onClick={handleCheckAgain}
                disabled={checkingOnce || retrying}
                className="btn-primary inline-flex items-center gap-2"
              >
                <RefreshCw
                  className={`size-4 ${checkingOnce ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                {checkingOnce ? "Checking..." : "Check Again"}
              </Button>
              {(isScoring || (attempt.transcript?.length ?? 0) > 0) && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleRetryScoring}
                  disabled={retrying || checkingOnce}
                  className="btn-secondary border border-light-800 inline-flex items-center gap-2"
                >
                  {retrying ? (
                    <Loader2
                      className="size-4 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <RefreshCw className="size-4" aria-hidden="true" />
                  )}
                  {retrying ? "Retrying Scoring..." : "Retry Scoring"}
                </Button>
              )}
              <Button
                asChild
                variant="outline"
                className="btn-secondary border border-light-800"
              >
                <Link
                  href={`/interview/${interviewId}`}
                  className="inline-flex items-center gap-2"
                >
                  <RotateCcw className="size-4" aria-hidden="true" />
                  Retake Interview
                </Link>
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

    return (
      <div
        role="status"
        aria-live="polite"
        className="rounded-2xl border border-light-800 bg-dark-200/80 p-6 sm:p-8 text-center flex flex-col items-center gap-4"
      >
        <Loader2
          className="size-10 animate-spin text-primary-200"
          aria-hidden="true"
        />
        <div className="flex flex-col gap-1">
          <h1 className="text-xl sm:text-2xl font-semibold text-white">
            {isScoring
              ? "Analyzing Your Interview..."
              : "Finalizing Session Transcript..."}
          </h1>
          <p className="text-sm text-light-400 max-w-md mx-auto">
            {isScoring
              ? "Evaluating all 6 assessment zones, verifying verbatim transcript quotes, and calibrating against your target role."
              : "Waiting for the voice worker to flush the final transcript checkpoint."}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 mt-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-success-100/40 bg-success-100/10 px-3 py-1 text-success-100">
            <CheckCircle2 className="size-3.5" aria-hidden="true" />
            Session Recorded
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 ${
              isScoring
                ? "border-primary-200 bg-primary-200/15 text-primary-200"
                : "border-light-800 bg-dark-300 text-light-400"
            }`}
          >
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            6-Zone Scoring &amp; Quote Verification
          </span>
        </div>
      </div>
    );
  }

  // ── 2. Incomplete Attempt State ───────────────────────────────────────
  if (attempt.status === "incomplete") {
    return (
      <div className="flex flex-col gap-6" aria-live="polite">
        <div className="rounded-2xl border border-amber-400/30 bg-dark-200/80 p-6 sm:p-8 flex flex-col items-center text-center gap-4">
          <div
            className="rounded-full bg-amber-400/15 p-3 text-amber-300"
            aria-hidden="true"
          >
            <Clock className="size-8" />
          </div>
          <div className="flex flex-col gap-1.5 max-w-lg">
            <h1 className="text-xl sm:text-2xl font-semibold text-white">
              Incomplete Attempt
            </h1>
            <p className="text-sm text-light-100/90 leading-relaxed">
              This session ended before enough evidence was gathered (under 60
              seconds or fewer than 2 substantive answers). To protect scoring
              accuracy, no numeric scores were generated.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 mt-2 no-print">
            <Button asChild className="btn-primary">
              <Link
                href={`/interview/${interviewId}`}
                className="inline-flex items-center gap-2"
              >
                <RotateCcw className="size-4" aria-hidden="true" />
                Retake Interview
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              className="btn-secondary border border-light-800"
            >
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

  // ── 3. Failed Scoring State (Sanitized — zero raw scoringError dumps) ──
  if (attempt.status === "failed" || !attempt.feedback) {
    const friendly = toFriendlyError(
      attempt.scoringError || 500,
      "scoring"
    );

    return (
      <div className="flex flex-col gap-6" aria-live="polite">
        <div
          role="alert"
          className="rounded-2xl border border-destructive-100/40 bg-dark-200/80 p-6 sm:p-8 flex flex-col items-center text-center gap-4"
        >
          <div
            className="rounded-full bg-destructive-100/15 p-3 text-destructive-100"
            aria-hidden="true"
          >
            <AlertTriangle className="size-8" />
          </div>
          <div className="flex flex-col gap-1.5 max-w-lg">
            <h1 className="text-xl sm:text-2xl font-semibold text-white">
              {friendly.title}
            </h1>
            <p className="text-sm text-light-100/90 leading-relaxed">
              {retryFriendlyMessage || friendly.message}
            </p>
            {friendly.referenceCode && (
              <p className="text-xs text-light-600 font-mono pt-1">
                Reference: {friendly.referenceCode}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 mt-2 no-print">
            <Button
              type="button"
              onClick={handleRetryScoring}
              disabled={retrying}
              className="btn-primary inline-flex items-center gap-2"
            >
              {retrying ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="size-4" aria-hidden="true" />
              )}
              {retrying ? "Retrying Scoring..." : "Retry Scoring"}
            </Button>
            <Button
              asChild
              variant="outline"
              className="btn-secondary border border-light-800"
            >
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
    <div className="flex flex-col gap-6 sm:gap-8" aria-live="polite">
      {/* Monochrome Brand Header (visible only in @media print / PDF export) */}
      <div className="hidden print:flex items-center justify-between border-b border-gray-300 pb-3">
        <div className="flex items-center gap-2.5">
          <Image
            src="/logo-print.svg"
            alt=""
            width={28}
            height={28}
            aria-hidden="true"
          />
          <span className="text-lg font-semibold tracking-tight text-slate-900">
            {BRAND.name}
          </span>
        </div>
        <span className="text-xs text-slate-600">
          6-Zone Interview Scorecard
        </span>
      </div>

      {/* Summary Header Card */}
      <div className="rounded-2xl border border-light-800 bg-dark-200/80 p-5 sm:p-6 flex flex-col gap-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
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
            <h1 className="text-2xl sm:text-3xl font-bold text-white capitalize break-words">
              {role} Interview — Attempt #{attempt.attemptNumber}
            </h1>
          </div>

          <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3 sm:gap-4 shrink-0">
            <div className="text-left sm:text-right">
              <p className="text-xs uppercase tracking-wider text-light-400">
                Weighted Score
              </p>
              <div className="flex items-baseline gap-1">
                <span className="text-3xl sm:text-4xl font-bold text-primary-200">
                  {feedback.totalScore}
                </span>
                <span className="text-sm text-light-400">/100</span>
              </div>
            </div>
            <span
              className={`rounded-full border px-3.5 sm:px-4 py-1.5 text-xs sm:text-sm font-semibold ${overallBandStyle(
                feedback.overallBand
              )}`}
            >
              {feedback.overallBand}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-light-400 border-t border-light-800 pt-4">
          <div className="flex items-center gap-1.5">
            <Image
              src="/calendar.svg"
              width={16}
              height={16}
              alt=""
              aria-hidden="true"
            />
            <span>
              {dayjs(feedback.scoredAt || attempt.startedAt).format(
                "MMM D, YYYY h:mm A"
              )}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Clock className="size-4 text-light-400" aria-hidden="true" />
            <span>Duration: {formatDuration(attempt.durationSec)}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <ShieldCheck
              className="size-4 text-success-100 shrink-0"
              aria-hidden="true"
            />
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

        {/* Embedded 6-Zone Visual Scorecard Chart */}
        <ZoneOverviewChart zoneScores={feedback.zoneScores} />
      </div>

      {/* Strengths & Areas for Improvement */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-light-800 bg-dark-200/70 p-5 flex flex-col gap-3">
          <h2 className="text-lg font-semibold text-success-100 flex items-center gap-2">
            <CheckCircle2 className="size-5 shrink-0" aria-hidden="true" />
            Key Strengths
          </h2>
          <ul className="flex flex-col gap-2 text-sm text-light-100 list-none">
            {feedback.strengths.map((s, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="text-success-100 mt-0.5" aria-hidden="true">
                  •
                </span>
                <span>{s}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl border border-light-800 bg-dark-200/70 p-5 flex flex-col gap-3">
          <h2 className="text-lg font-semibold text-amber-300 flex items-center gap-2">
            <TrendingUp className="size-5 shrink-0" aria-hidden="true" />
            Areas for Improvement
          </h2>
          <ul className="flex flex-col gap-2 text-sm text-light-100 list-none">
            {feedback.areasForImprovement.map((area, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="text-amber-300 mt-0.5" aria-hidden="true">
                  •
                </span>
                <span>{area}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Canonical 6 Assessment Zones */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-xl sm:text-2xl font-semibold text-white">
            6-Zone Assessment Breakdown
          </h2>
          <span className="text-xs text-light-400 no-print">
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

      {/* Footer Actions (hidden automatically in Print Preview) */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-6 no-print">
        <Button
          asChild
          variant="outline"
          className="btn-secondary border border-light-800"
        >
          <Link href="/">Back to Dashboard</Link>
        </Button>

        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => window.print()}
            className="btn-secondary border border-light-800 inline-flex items-center gap-2"
          >
            <Printer className="size-4" aria-hidden="true" />
            Print / Save PDF
          </Button>
          <Button asChild className="btn-primary">
            <Link href={`/interview/${interviewId}`}>Retake Interview</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
