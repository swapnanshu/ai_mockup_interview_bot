type SetupMode = import("@/lib/schemas/interview").SetupMode;
type InterviewType = import("@/lib/schemas/interview").InterviewType;
type SeniorityLevel = import("@/lib/schemas/interview").SeniorityLevel;
type DurationPreset = import("@/lib/schemas/interview").DurationPreset;
type TrackId = import("@/lib/schemas/interview").TrackId;
type CandidateProfile = import("@/lib/schemas/interview").CandidateProfile;
type CompetencyModule = import("@/lib/schemas/interview").CompetencyModule;
type InterviewPlan = import("@/lib/schemas/interview").InterviewPlan;
type JdSummary = import("@/lib/schemas/interview").JdSummary;
type InterviewDoc = import("@/lib/schemas/interview").InterviewDoc;

type AssessmentZoneName = import("@/lib/schemas/scoring").AssessmentZoneName;
type HireBarBand = import("@/lib/schemas/scoring").HireBarBand;
type AttemptStatus = import("@/lib/schemas/scoring").AttemptStatus;
type EndReason = import("@/lib/schemas/scoring").EndReason;
type Turn = import("@/lib/schemas/scoring").Turn;
type LoggedNudge = import("@/lib/schemas/scoring").LoggedNudge;
type EvidenceQuote = import("@/lib/schemas/scoring").EvidenceQuote;
type ZoneEvaluation = import("@/lib/schemas/scoring").ZoneEvaluation;
type AttemptFeedback = import("@/lib/schemas/scoring").AttemptFeedback;
type AttemptDoc = import("@/lib/schemas/scoring").AttemptDoc;

/** @deprecated Legacy 5-zone feedback shape; replaced by AttemptFeedback in Milestone 5. */
interface Feedback {
  id: string;
  interviewId: string;
  totalScore: number;
  categoryScores: Array<{
    name: string;
    score: number;
    comment: string;
  }>;
  strengths: string[];
  areasForImprovement: string[];
  finalAssessment: string;
  createdAt: string;
}

interface Interview {
  id: string;
  userId: string;
  role: string;
  level: string;
  techstack: string[];
  createdAt: string;
  setupMode?: SetupMode;
  trackId?: TrackId;
  interviewType?: InterviewType;
  durationPreset?: DurationPreset;
  jdText?: string;
  jdSummary?: JdSummary;
  usedCandidateProfile?: boolean;
  plan?: InterviewPlan;
  coverImage?: string;
  /** @deprecated Legacy field retained until M4/M5 UI migration. */
  questions?: string[];
  /** @deprecated Legacy field; prefer interviewType. */
  type: string;
  /** @deprecated Legacy field. */
  finalized?: boolean;
}

/** @deprecated Legacy feedback creation params; replaced in Milestone 5. */
interface CreateFeedbackParams {
  interviewId: string;
  userId: string;
  transcript: { role: string; content: string }[];
  feedbackId?: string;
}

interface User {
  name: string;
  email: string;
  id: string;
  candidateProfile?: CandidateProfile | null;
}

interface InterviewCardProps {
  id?: string;
  userId?: string;
  role: string;
  type: string;
  techstack: string[];
  createdAt?: string;
}

interface AgentProps {
  userName: string;
  userId?: string;
  interviewId?: string;
  feedbackId?: string;
  type: "generate" | "interview";
  questions?: string[];
}

interface RouteParams {
  params: Promise<Record<string, string>>;
  searchParams: Promise<Record<string, string>>;
}

/** @deprecated Legacy feedback lookup params; replaced in Milestone 5. */
interface GetFeedbackByInterviewIdParams {
  interviewId: string;
  userId: string;
}

interface SignInParams {
  email: string;
  idToken: string;
}

interface SignUpParams {
  uid: string;
  name: string;
  email: string;
  password: string;
}

type FormType = "sign-in" | "sign-up";

/** @deprecated Unused legacy form props. */
interface InterviewFormProps {
  interviewId: string;
  role: string;
  level: string;
  type: string;
  techstack: string[];
  amount: number;
}

interface TechIconProps {
  techStack: string[];
}
