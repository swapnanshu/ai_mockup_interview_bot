import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import AttemptHistoryBar from "@/app/components/AttemptHistoryBar";
import FeedbackStatusView from "@/app/components/FeedbackStatusView";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/actions/auth.actions";
import {
  getAttemptsByInterviewId,
  getInterviewById,
} from "@/lib/actions/general.actions";

interface FeedbackPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ attemptId?: string }>;
}

const FeedbackPage = async ({ params, searchParams }: FeedbackPageProps) => {
  const { id } = await params;
  const { attemptId } = await searchParams;

  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");

  const interview = await getInterviewById(id);
  if (!interview || interview.userId !== user.id) {
    notFound();
  }

  const attempts = await getAttemptsByInterviewId(id, user.id);
  const selectedAttempt =
    (attemptId ? attempts.find((a) => a.id === attemptId) : undefined) ??
    attempts[0] ??
    null;

  return (
    <section className="section-feedback max-w-6xl mx-auto w-full flex flex-col gap-6">
      {attempts.length > 0 && selectedAttempt ? (
        <>
          <AttemptHistoryBar
            interviewId={id}
            attempts={attempts}
            selectedAttemptId={selectedAttempt.id}
          />
          <FeedbackStatusView
            interviewId={id}
            role={interview.role}
            level={interview.level}
            interviewType={interview.interviewType ?? "mixed"}
            durationPreset={interview.durationPreset ?? "quick_drill"}
            modules={interview.plan?.modules ?? []}
            initialAttempt={selectedAttempt}
          />
        </>
      ) : (
        <div className="rounded-2xl border border-light-800 bg-dark-200/80 p-8 text-center flex flex-col items-center gap-4">
          <h1 className="text-2xl font-semibold text-white capitalize">
            {interview.role} Interview
          </h1>
          <p className="text-sm text-light-400 max-w-md">
            You haven&apos;t completed an attempt for this interview yet. Start a
            voice session to receive evidence-backed 6-zone feedback.
          </p>
          <div className="flex items-center gap-3">
            <Button asChild className="btn-primary">
              <Link href={`/interview/${id}`}>Start Interview</Link>
            </Button>
            <Button asChild variant="outline" className="btn-secondary">
              <Link href="/">Back to Dashboard</Link>
            </Button>
          </div>
        </div>
      )}
    </section>
  );
};

export default FeedbackPage;
