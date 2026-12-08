import { z } from "zod";

/**
 * Canonical 6 assessment zones evaluated on every v1 interview (ADR 0002).
 * Order is fixed for consistent longitudinal tracking and UI rendering.
 */
export const ASSESSMENT_ZONE_NAMES = [
  "Technical & Domain Mastery",
  "Problem Solving & Structured Thinking",
  "Impact, Ownership & Experience Depth",
  "Communication & Clarity",
  "Probing Resilience & Adaptability",
  "Role & Level Readiness",
] as const;

export const AssessmentZoneNameSchema = z.enum(ASSESSMENT_ZONE_NAMES);
export type AssessmentZoneName = z.infer<typeof AssessmentZoneNameSchema>;

export const HIRE_BAR_BANDS = [
  "Below Bar",
  "Borderline",
  "Meets Bar",
  "Strong Hire",
] as const;

export const HireBarBandSchema = z.enum(HIRE_BAR_BANDS);
export type HireBarBand = z.infer<typeof HireBarBandSchema>;

export const ATTEMPT_STATUSES = [
  "in_progress",
  "scoring",
  "ready",
  "incomplete",
  "failed",
] as const;

export const AttemptStatusSchema = z.enum(ATTEMPT_STATUSES);
export type AttemptStatus = z.infer<typeof AttemptStatusSchema>;

export const END_REASONS = [
  "completed",
  "hard_cutoff",
  "idle_timeout",
  "user_ended",
  "disconnected",
] as const;

export const EndReasonSchema = z.enum(END_REASONS);
export type EndReason = z.infer<typeof EndReasonSchema>;

export const TurnSchema = z.object({
  turnId: z.string().min(1),
  role: z.enum(["user", "assistant"]),
  content: z.string(),
  timestampMs: z.number().nonnegative(),
  moduleId: z.string().min(1),
});
export type Turn = z.infer<typeof TurnSchema>;

export const LoggedNudgeSchema = z.object({
  moduleId: z.string().min(1),
  turnId: z.string().min(1),
  reason: z.string().min(1),
});
export type LoggedNudge = z.infer<typeof LoggedNudgeSchema>;

export const EvidenceQuoteSchema = z.object({
  turnId: z.string().min(1),
  quote: z.string().min(1),
  polarity: z.enum(["positive", "gap"]),
  note: z.string().min(1),
});
export type EvidenceQuote = z.infer<typeof EvidenceQuoteSchema>;

export const ZoneEvaluationSchema = z.object({
  name: AssessmentZoneNameSchema,
  score: z.number().min(0).max(100).nullable(),
  band: HireBarBandSchema.nullable(),
  summary: z.string(),
  evidenceQuotes: z.array(EvidenceQuoteSchema).max(3),
  missingSignals: z.array(z.string()).max(3),
  sampleRewrite: z.string().nullable(),
});
export type ZoneEvaluation = z.infer<typeof ZoneEvaluationSchema>;

/**
 * Single-pass structured output expected from the scoring LLM (ADR 0005).
 * Server code derives `band`, `totalScore`, `overallBand`, and `unverifiedQuotesDropped`.
 */
export const ScoringLLMZoneOutputSchema = z.object({
  name: AssessmentZoneNameSchema,
  score: z.number().min(0).max(100).nullable(),
  summary: z.string(),
  evidenceQuotes: z.array(EvidenceQuoteSchema).max(3),
  missingSignals: z.array(z.string()).max(3),
  sampleRewrite: z.string().nullable(),
});
export type ScoringLLMZoneOutput = z.infer<typeof ScoringLLMZoneOutputSchema>;

export const ScoringLLMOutputSchema = z.object({
  zoneScores: z.array(ScoringLLMZoneOutputSchema).length(6),
  strengths: z.array(z.string()),
  areasForImprovement: z.array(z.string()),
  finalAssessment: z.string(),
});
export type ScoringLLMOutput = z.infer<typeof ScoringLLMOutputSchema>;

export const AttemptFeedbackSchema = z.object({
  totalScore: z.number().min(0).max(100),
  overallBand: HireBarBandSchema,
  zoneScores: z.array(ZoneEvaluationSchema).length(6),
  strengths: z.array(z.string()),
  areasForImprovement: z.array(z.string()),
  finalAssessment: z.string(),
  scoredAt: z.string(),
  unverifiedQuotesDropped: z.number().int().nonnegative(),
});
export type AttemptFeedback = z.infer<typeof AttemptFeedbackSchema>;

export const AttemptDocSchema = z.object({
  id: z.string().min(1),
  interviewId: z.string().min(1),
  userId: z.string().min(1),
  attemptNumber: z.number().int().positive(),
  status: AttemptStatusSchema,
  startedAt: z.string(),
  endedAt: z.string().optional(),
  durationSec: z.number().nonnegative().optional(),
  endReason: EndReasonSchema.optional(),
  transcript: z.array(TurnSchema),
  nudges: z.array(LoggedNudgeSchema),
  lastCheckpointAt: z.string().optional(),
  feedback: AttemptFeedbackSchema.optional(),
  scoringError: z.string().optional(),
});
export type AttemptDoc = z.infer<typeof AttemptDocSchema>;
