import React from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Signal } from "lucide-react";

import Agent from "@/app/components/Agent";
import { InterviewBadge } from "@/app/components/InterviewBadge";
import { TechStackIcons } from "@/app/components/TechStackIcons";
import { DURATION_PRESETS } from "@/constants/tracks";
import { getCurrentUser } from "@/lib/actions/auth.actions";
import { getInterviewById } from "@/lib/actions/general.actions";
import type { DurationPreset } from "@/lib/schemas/interview";

const InterviewSessionPage = async ({ params }: RouteParams) => {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");

  const interview = await getInterviewById(id);
  if (!interview) notFound();
  if (interview.userId && interview.userId !== user.id) notFound();

  const durationPreset: DurationPreset =
    interview.durationPreset === "full_mock" ? "full_mock" : "quick_drill";
  const durationLabel = DURATION_PRESETS[durationPreset].label;
  const interviewType = interview.interviewType ?? interview.type ?? "mixed";
  const moduleTitles =
    interview.plan?.modules?.map((m) => m.title).filter(Boolean) ?? [];
  const moduleCount = moduleTitles.length || interview.questions?.length || 3;
  const firstModuleTitle = moduleTitles[0] ?? "Opening Topic";
  const shortId = id.slice(0, 6).toUpperCase();

  return (
    <div className="-mt-3 sm:-mt-4 flex flex-col gap-4">
      {/* Compact Session Header matching responsive spec */}
      <div className="flex flex-col gap-2 pb-3 border-b border-white/10">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-light-400">
          <span>
            Interview ID: <span className="font-mono text-light-100">#{shortId}</span> ·{" "}
            {durationLabel} · Live Voice Session
          </span>
          <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium">
            <Signal className="size-3.5" aria-hidden="true" />
            <span>Voice Ready</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <Link
              href="/"
              aria-label="Back to Dashboard"
              title="Back to Dashboard"
              className="inline-flex items-center justify-center size-9 rounded-full border border-white/10 bg-dark-200/80 text-light-400 hover:text-primary-200 hover:border-primary-200/40 transition-colors shrink-0"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
            </Link>
            <InterviewBadge
              setupMode={interview.setupMode}
              trackId={interview.trackId}
              role={interview.role}
              techstack={interview.techstack}
              interviewType={interviewType}
              size="sm"
            />
            <h1 className="text-lg sm:text-2xl font-semibold text-white capitalize tracking-tight truncate">
              {interview.role} Interview
            </h1>
          </div>

          <TechStackIcons techStack={interview.techstack || []} />
        </div>
      </div>

      <Agent
        userName={user.name || "Candidate"}
        userId={user.id}
        interviewId={id}
        role={interview.role}
        level={interview.level}
        interviewType={interviewType}
        durationPreset={durationPreset}
        moduleCount={moduleCount}
        firstModuleTitle={firstModuleTitle}
        moduleTitles={moduleTitles}
      />
    </div>
  );
};

export default InterviewSessionPage;
