import dayjs from "dayjs";
import type { QueryDocumentSnapshot } from "firebase-admin/firestore";
import Image from "next/image";
import Link from "next/link";
import React from "react";

import { Button } from "@/components/ui/button";
import { db } from "@/firebase/admin";
import { getFeedbackByInterviewId } from "@/lib/actions/general.actions";
import { getRandomInterviewCover } from "@/lib/utils";
import { TechStackIcons } from "./TechStackIcons";

interface V1InterviewCardProps extends InterviewCardProps {
  setupMode?: "tailored" | "curated";
  durationPreset?: "quick_drill" | "full_mock";
  interviewType?: "technical" | "behavioral" | "mixed";
  level?: string;
  coverImage?: string;
}

interface AttemptSummary {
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

const InterviewCard = async ({
  id,
  userId,
  role,
  type,
  techstack,
  createdAt,
  setupMode,
  durationPreset,
  interviewType,
  level,
  coverImage,
}: V1InterviewCardProps) => {
  let attemptCount = 0;
  let latestAttempt: AttemptSummary | null = null;

  if (userId && id) {
    const attemptsSnap = await db
      .collection("attempts")
      .where("interviewId", "==", id)
      .where("userId", "==", userId)
      .get();

    if (!attemptsSnap.empty) {
      const attempts: AttemptSummary[] = attemptsSnap.docs
        .map((doc: QueryDocumentSnapshot) => ({ id: doc.id, ...doc.data() }) as AttemptSummary)
        .sort((a: AttemptSummary, b: AttemptSummary) => (b.attemptNumber ?? 0) - (a.attemptNumber ?? 0));
      attemptCount = attempts.length;
      latestAttempt =
        attempts.find((a: AttemptSummary) => a.status === "ready" && a.feedback) ?? attempts[0];
    }
  }

  const legacyFeedback =
    !latestAttempt?.feedback && userId && id
      ? await getFeedbackByInterviewId({
          interviewId: id,
          userId,
        })
      : null;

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

  const score =
    latestAttempt?.feedback?.totalScore ?? legacyFeedback?.totalScore ?? null;
  const band = latestAttempt?.feedback?.overallBand ?? null;
  const assessmentText =
    latestAttempt?.feedback?.finalAssessment ??
    legacyFeedback?.finalAssessment ??
    "Take this interview to receive evidence-backed 6-zone feedback.";

  const hasReport = Boolean(latestAttempt?.feedback || legacyFeedback);
  const reportHref = latestAttempt?.feedback
    ? `/interview/${id}/feedback?attemptId=${latestAttempt.id}`
    : `/interview/${id}/feedback`;

  const formattedDate = dayjs(
    latestAttempt?.startedAt || legacyFeedback?.createdAt || createdAt || Date.now()
  ).format("MMM D, YYYY");

  return (
    <div className="card-border w-[360px] max-sm:w-full min-h-96">
      <div className="card-interview">
        <div>
          <div className="absolute top-0 right-0 flex items-center gap-1.5 px-3 py-1.5 rounded-bl-lg bg-light-600">
            <p className="badge-text">{normalizedType}</p>
          </div>

          <Image
            className="rounded-full object-fit size-[60px]"
            src={coverImage || getRandomInterviewCover()}
            alt="interview-cover"
            width={60}
            height={60}
          />

          <h3 className="mt-5 capitalize">{role} Interview</h3>

          <div className="flex flex-wrap items-center gap-1.5 mt-2">
            {setupLabel && (
              <span className="rounded-full bg-dark-300 border border-light-800 px-2.5 py-0.5 text-[11px] font-medium text-primary-200">
                {setupLabel}
              </span>
            )}
            {durationLabel && (
              <span className="rounded-full bg-dark-300 border border-light-800 px-2.5 py-0.5 text-[11px] font-medium text-light-100">
                {durationLabel}
              </span>
            )}
            {level && (
              <span className="rounded-full bg-dark-300 border border-light-800 px-2.5 py-0.5 text-[11px] font-medium text-light-400 capitalize">
                {level}
              </span>
            )}
            {attemptCount > 0 && (
              <span className="rounded-full bg-primary-200/15 px-2.5 py-0.5 text-[11px] font-medium text-primary-200">
                {attemptCount} {attemptCount === 1 ? "attempt" : "attempts"}
              </span>
            )}
          </div>

          <div className="flex flex-row gap-5 mt-3">
            <div className="flex flex-row gap-2 items-center">
              <Image
                src="/calendar.svg"
                alt="calendar"
                width={22}
                height={22}
              />
              <p>{formattedDate}</p>
            </div>
            <div className="flex flex-row gap-2 items-center">
              <Image src="/star.svg" alt="star" width={22} height={22} />
              <p>
                {score !== null ? `${score}/100` : "---/100"}
                {band ? ` · ${band}` : ""}
              </p>
            </div>
          </div>

          <p className="line-clamp-2 mt-4">{assessmentText}</p>
        </div>

        <div className="flex flex-row justify-between items-center gap-2">
          <TechStackIcons techStack={techstack} />
          <div className="flex items-center gap-2">
            {hasReport ? (
              <>
                <Button asChild variant="outline" className="btn-secondary text-xs px-3">
                  <Link href={`/interview/${id}`}>Retake</Link>
                </Button>
                <Button asChild className="btn-primary text-xs px-4">
                  <Link href={reportHref}>Report</Link>
                </Button>
              </>
            ) : (
              <Button asChild className="btn-primary">
                <Link href={`/interview/${id}`}>Start Interview</Link>
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default InterviewCard;
