import React from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import Agent from "@/app/components/Agent";
import { InterviewBadge } from "@/app/components/InterviewBadge";
import { TechStackIcons } from "@/app/components/TechStackIcons";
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
  const interviewType = interview.interviewType ?? interview.type ?? "mixed";
  const moduleTitles =
    interview.plan?.modules?.map((m) => m.title).filter(Boolean) ?? [];
  const moduleCount =
    moduleTitles.length || interview.questions?.length || 3;
  const firstModuleTitle = moduleTitles[0] ?? "Opening Topic";

  return (
    <div className="-mt-2 flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-light-800/80">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/"
            aria-label="Back to Dashboard"
            title="Back to Dashboard"
            className="inline-flex items-center justify-center size-9 rounded-full border border-light-800 bg-dark-200/80 text-light-400 hover:text-primary-200 hover:border-primary-200/40 transition-colors shrink-0"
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
          <h1 className="text-xl sm:text-2xl font-semibold text-white capitalize tracking-tight">
            {interview.role} Interview
          </h1>
        </div>

        <TechStackIcons techStack={interview.techstack || []} />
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
