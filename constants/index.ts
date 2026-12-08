export {
  ASSESSMENT_ZONE_NAMES,
  AssessmentZoneNameSchema,
  ATTEMPT_STATUSES,
  AttemptDocSchema,
  AttemptFeedbackSchema,
  AttemptStatusSchema,
  END_REASONS,
  EndReasonSchema,
  EvidenceQuoteSchema,
  HIRE_BAR_BANDS,
  HireBarBandSchema,
  LoggedNudgeSchema,
  ScoringLLMOutputSchema,
  ScoringLLMZoneOutputSchema,
  TurnSchema,
  ZoneEvaluationSchema,
} from "@/lib/schemas/scoring";
export {
  CandidateProfileSchema,
  CompetencyModuleSchema,
  CreateInterviewRequestSchema,
  DurationPresetSchema,
  InterviewDocSchema,
  InterviewPlanSchema,
  InterviewTypeSchema,
  JdSummarySchema,
  ParseJdResponseSchema,
  SeniorityLevelSchema,
  SetupModeSchema,
  TrackIdSchema,
} from "@/lib/schemas/interview";
export {
  CURATED_TRACK_LIST,
  CURATED_TRACKS_CATALOG,
  DURATION_PRESETS,
} from "@/constants/tracks";
export {
  CONCEPTUAL_SKILL_ICONS,
  TECH_SLUG_MAP,
  TECH_SLUG_MAP as mappings,
} from "@/lib/icons/techRegistry";

/**
 * @deprecated Random company cover logos are deprecated; use `InterviewBadge` and `resolveInterviewBadge`.
 */
export const interviewCovers = [
  "/adobe.png",
  "/amazon.png",
  "/facebook.png",
  "/hostinger.png",
  "/pinterest.png",
  "/quora.png",
  "/reddit.png",
  "/skype.png",
  "/spotify.png",
  "/telegram.png",
  "/tiktok.png",
  "/yahoo.png",
];
