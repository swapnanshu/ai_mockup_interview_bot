import { z } from "zod";
import { AssessmentZoneNameSchema } from "./scoring";

export const SetupModeSchema = z.enum(["tailored", "curated"]);
export type SetupMode = z.infer<typeof SetupModeSchema>;

export const InterviewTypeSchema = z.enum(["technical", "behavioral", "mixed"]);
export type InterviewType = z.infer<typeof InterviewTypeSchema>;

export const SeniorityLevelSchema = z.enum(["entry", "mid", "senior"]);
export type SeniorityLevel = z.infer<typeof SeniorityLevelSchema>;

export const DurationPresetSchema = z.enum(["quick_drill", "full_mock"]);
export type DurationPreset = z.infer<typeof DurationPresetSchema>;

export const TrackIdSchema = z.enum([
  "frontend",
  "backend",
  "fullstack",
  "system_design",
  "behavioral",
]);
export type TrackId = z.infer<typeof TrackIdSchema>;

export const CandidateProfileSchema = z.object({
  headline: z.string().min(1),
  yearsExperience: z.number().nonnegative().optional(),
  skills: z.array(z.string()),
  projectsSummary: z.array(z.string()).min(1).max(5),
  experienceSummary: z.array(z.string()).min(1).max(5),
  rawTextExcerpt: z.string().max(6000),
  sourceType: z.enum(["pdf", "docx", "paste"]),
  updatedAt: z.string(),
});
export type CandidateProfile = z.infer<typeof CandidateProfileSchema>;

export const CompetencyModuleSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  anchorQuestion: z.string().min(1),
  targetZones: z.array(AssessmentZoneNameSchema).min(1),
  expectedSignals: z.array(z.string()).min(1).max(4),
  redFlags: z.array(z.string()).min(1).max(3),
  probeAngles: z.array(z.string()).min(1).max(2),
  targetDurationSec: z.number().int().positive(),
});
export type CompetencyModule = z.infer<typeof CompetencyModuleSchema>;

export const InterviewPlanSchema = z.object({
  version: z.literal(1),
  modules: z.array(CompetencyModuleSchema).min(2).max(5),
  rubricCalibrationNotes: z.string().min(1),
});
export type InterviewPlan = z.infer<typeof InterviewPlanSchema>;

export const JdSummarySchema = z.object({
  mustHaveSkills: z.array(z.string()),
  keyResponsibilities: z.array(z.string()),
  resumeGaps: z.array(z.string()),
});
export type JdSummary = z.infer<typeof JdSummarySchema>;

export const ParseJdResponseSchema = z.object({
  role: z.string().min(1),
  level: SeniorityLevelSchema,
  interviewType: InterviewTypeSchema,
  techstack: z.array(z.string()).min(1),
});
export type ParseJdResponse = z.infer<typeof ParseJdResponseSchema>;

export const CreateInterviewRequestSchema = z
  .object({
    setupMode: SetupModeSchema,
    trackId: TrackIdSchema.optional(),
    role: z.string().min(1).max(120),
    level: SeniorityLevelSchema,
    interviewType: InterviewTypeSchema,
    durationPreset: DurationPresetSchema,
    techstack: z.array(z.string().min(1)).max(20),
    jdText: z.string().max(8000).optional(),
    useCandidateProfile: z.boolean().default(true),
  })
  .superRefine((data, ctx) => {
    if (data.setupMode === "curated" && !data.trackId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["trackId"],
        message: "trackId is required when setupMode is 'curated'",
      });
    }
    if (
      data.setupMode === "tailored" &&
      (!data.jdText || data.jdText.trim().length < 20)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["jdText"],
        message: "jdText (at least 20 characters) is required in 'tailored' mode",
      });
    }
  });
export type CreateInterviewRequest = z.infer<typeof CreateInterviewRequestSchema>;

export const InterviewDocSchema = z.object({
  id: z.string().min(1),
  userId: z.string().min(1),
  setupMode: SetupModeSchema,
  trackId: TrackIdSchema.optional(),
  role: z.string().min(1),
  level: SeniorityLevelSchema,
  interviewType: InterviewTypeSchema,
  durationPreset: DurationPresetSchema,
  techstack: z.array(z.string()),
  jdText: z.string().max(8000).optional(),
  jdSummary: JdSummarySchema.optional(),
  usedCandidateProfile: z.boolean(),
  plan: InterviewPlanSchema,
  coverImage: z.string(),
  createdAt: z.string(),
});
export type InterviewDoc = z.infer<typeof InterviewDocSchema>;
