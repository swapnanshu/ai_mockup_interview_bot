import Link from "next/link";
import { redirect } from "next/navigation";
import React from "react";
import { ArrowLeft } from "lucide-react";

import InterviewSetupWizard from "@/app/components/InterviewSetupWizard";
import type { SetupMode, TrackId } from "@/app/components/CuratedTrackGrid";
import { getCurrentUser } from "@/lib/actions/auth.actions";
import type { CandidateProfile } from "@/lib/resume/parseResume";

const VALID_TRACKS = new Set<TrackId>([
  "frontend",
  "backend",
  "fullstack",
  "system_design",
  "behavioral",
]);

interface InterviewSetupPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const InterviewSetupPage = async ({
  searchParams,
}: InterviewSetupPageProps) => {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");

  const params = await searchParams;
  const rawMode = typeof params.mode === "string" ? params.mode : undefined;
  const rawTrack = typeof params.track === "string" ? params.track : undefined;

  const initialMode: SetupMode = rawMode === "curated" ? "curated" : "tailored";
  const initialTrackId: TrackId =
    rawTrack && VALID_TRACKS.has(rawTrack as TrackId)
      ? (rawTrack as TrackId)
      : "frontend";

  const candidateProfile =
    (user as User & { candidateProfile?: CandidateProfile | null })
      .candidateProfile ?? null;

  return (
    <section className="space-y-6">
      <div className="space-y-2">
        <nav aria-label="Breadcrumb">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-light-400 hover:text-primary-200 transition-colors"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            <span>Back to Dashboard</span>
          </Link>
        </nav>
        <h1 className="text-2xl sm:text-3xl font-bold text-white">
          Create Mock Interview
        </h1>
        <p className="text-sm sm:text-base text-light-400">
          Configure a tailored JD + Resume session or launch a curated
          engineering track.
        </p>
      </div>

      <InterviewSetupWizard
        initialProfile={candidateProfile}
        initialMode={initialMode}
        initialTrackId={initialTrackId}
      />
    </section>
  );
};

export default InterviewSetupPage;
