import React from "react";
import Image from "next/image";
import { notFound, redirect } from "next/navigation";
import Agent from "@/app/components/Agent";
import { TechStackIcons } from "@/app/components/TechStackIcons";
import { DURATION_PRESETS } from "@/constants/tracks";
import { getCurrentUser } from "@/lib/actions/auth.actions";
import { getInterviewById } from "@/lib/actions/general.actions";
import type { DurationPreset } from "@/lib/schemas/interview";
import { getRandomInterviewCover } from "@/lib/utils";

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
  const moduleCount =
    interview.plan?.modules?.length ?? interview.questions?.length ?? 3;
  const firstModuleTitle =
    interview.plan?.modules?.[0]?.title ?? "Opening Topic";

  return (
    <>
      <div className="flex flex-row gap-4 justify-between items-center flex-wrap">
        <div className="flex flex-row gap-4 items-center max-sm:flex-col">
          <div className="flex flex-row gap-4 items-center">
            <Image
              src={interview.coverImage || getRandomInterviewCover()}
              alt="cover-image"
              width={40}
              height={40}
              className="rounded-full object-cover size-[40px]"
            />
            <h3 className="capitalize">{interview.role} Interview</h3>
          </div>

          <TechStackIcons techStack={interview.techstack} />
        </div>

        <div className="flex items-center gap-2">
          <span className="bg-dark-200 px-3.5 py-1.5 rounded-lg text-sm capitalize text-light-100">
            {interview.level}
          </span>
          <span className="bg-dark-200 px-3.5 py-1.5 rounded-lg text-sm capitalize text-primary-200">
            {interviewType}
          </span>
          <span className="bg-primary-200/15 border border-primary-200/30 px-3.5 py-1.5 rounded-lg text-sm font-medium text-primary-100">
            {durationLabel}
          </span>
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
      />
    </>
  );
};

export default InterviewSessionPage;
