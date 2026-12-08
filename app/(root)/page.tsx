import Image from "next/image";
import Link from "next/link";
import React from "react";

import CuratedTrackGrid from "@/app/components/CuratedTrackGrid";
import InterviewCard from "@/app/components/InterviewCard";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/actions/auth.actions";
import { getInterviewsByUserId } from "@/lib/actions/general.actions";

type V1InterviewRecord = Interview & {
  setupMode?: "tailored" | "curated";
  durationPreset?: "quick_drill" | "full_mock";
  interviewType?: "technical" | "behavioral" | "mixed";
  coverImage?: string;
};

const HomePage = async () => {
  const user = await getCurrentUser();
  const userInterviews = user?.id
    ? ((await getInterviewsByUserId(user.id)) as V1InterviewRecord[] | null)
    : [];

  const hasPastInterviews = (userInterviews?.length ?? 0) > 0;

  return (
    <>
      <section className="card-cta">
        <div className="flex flex-col gap-6 max-w-lg">
          <h2>Get Interview-Ready with AI-Powered Practice &amp; Feedback</h2>
          <p className="text-lg">
            Practice tailored JD &amp; resume interviews or curated engineering tracks with
            evidence-backed feedback.
          </p>

          <Button asChild className="btn-primary max-sm:w-full">
            <Link href="/interview">Create Mock Interview</Link>
          </Button>
        </div>
        <Image
          className="max-sm:hidden"
          src="/robot.png"
          alt="AI Interview Assistant"
          width={400}
          height={400}
        />
      </section>

      <section className="flex flex-col gap-6 mt-8">
        <h2>Your Interviews</h2>
        <div className="interviews-section">
          {hasPastInterviews ? (
            userInterviews?.map((interview) => (
              <InterviewCard
                key={interview.id}
                id={interview.id}
                userId={user?.id}
                role={interview.role}
                type={interview.interviewType || interview.type}
                techstack={interview.techstack || []}
                createdAt={interview.createdAt}
                setupMode={interview.setupMode}
                durationPreset={interview.durationPreset}
                interviewType={interview.interviewType}
                level={interview.level}
                coverImage={interview.coverImage}
              />
            ))
          ) : (
            <p>
              You do not have any interviews yet. Create a tailored session or pick a
              curated track below.
            </p>
          )}
        </div>
      </section>

      <section className="flex flex-col gap-6 mt-8">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2>Curated Role Tracks</h2>
            <p className="text-sm text-light-400 mt-1">
              Quick-launch structured engineering interviews calibrated by seniority.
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
