import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { generateObject } from "ai";

const google = createGoogleGenerativeAI({
  apiKey: process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GOOGLE_API_KEY,
});
import { NextRequest } from "next/server";
import { z } from "zod";

import { db } from "@/firebase/admin";
import { getCurrentUser } from "@/lib/actions/auth.actions";
import type { CandidateProfile } from "@/lib/resume/parseResume";
import { getRandomInterviewCover } from "@/lib/utils";

const ASSESSMENT_ZONES = [
  "Technical & Domain Mastery",
  "Problem Solving & Structured Thinking",
  "Impact, Ownership & Experience Depth",
  "Communication & Clarity",
  "Probing Resilience & Adaptability",
  "Role & Level Readiness",
] as const;

const AssessmentZoneSchema = z.enum(ASSESSMENT_ZONES);

const CreateInterviewRequestSchema = z
  .object({
    setupMode: z.enum(["tailored", "curated"]),
    trackId: z
      .enum(["frontend", "backend", "fullstack", "system_design", "behavioral"])
      .optional(),
    role: z.string().trim().min(2).max(120),
    level: z.enum(["entry", "mid", "senior"]),
    interviewType: z.enum(["technical", "behavioral", "mixed"]),
    durationPreset: z.enum(["quick_drill", "full_mock"]),
    techstack: z.array(z.string().trim().min(1).max(60)).max(15).default([]),
    jdText: z.string().trim().max(8000).optional(),
    useCandidateProfile: z.boolean().default(true),
  })
  .superRefine((data, ctx) => {
    if (data.setupMode === "tailored" && (!data.jdText || data.jdText.length < 30)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["jdText"],
        message: "Job Description (at least 30 characters) is required in Tailored Mode.",
      });
    }
    if (data.setupMode === "curated" && !data.trackId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["trackId"],
        message: "trackId is required in Curated Role Track Mode.",
      });
    }
  });

function sanitizeVoiceQuestion(question: string): string {
  return question
    .replace(/[*_`#<>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Health-check endpoint
export async function GET() {
  return Response.json(
    { success: true, data: "Interview generation API online." },
    { status: 200 }
  );
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const rawBody = await request.json().catch(() => null);
    const parsed = CreateInterviewRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return Response.json(
        {
          success: false,
          error: parsed.error.issues[0]?.message || "Invalid interview setup request.",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const isQuickDrill = input.durationPreset === "quick_drill";
    const minModules = isQuickDrill ? 2 : 4;
    const maxModules = isQuickDrill ? 3 : 5;
    const defaultModuleDurationSec = isQuickDrill ? 150 : 170;

    let candidateProfile: CandidateProfile | null = null;
    if (input.useCandidateProfile) {
      const userSnap = await db.collection("users").doc(user.id).get();
      const rawProfile = userSnap.data()?.candidateProfile as
        | CandidateProfile
        | null
        | undefined;
      if (rawProfile && rawProfile.headline) {
        candidateProfile = rawProfile;
      }
    }

    const CompetencyModuleOutputSchema = z.object({
      id: z.string(),
      title: z.string().min(2).max(80),
      anchorQuestion: z
        .string()
        .min(10)
        .max(500)
        .describe(
          "Voice-safe opening question for this module. Plain spoken English only: no markdown, no asterisks, no backticks, no slashes, no bullet points."
        ),
      targetZones: z.array(AssessmentZoneSchema).min(1).max(3),
      expectedSignals: z.array(z.string()).min(2).max(4),
      redFlags: z.array(z.string()).min(1).max(3),
      probeAngles: z.array(z.string()).min(1).max(2),
      targetDurationSec: z.number().int().min(90).max(240),
    });

    const PlanGenerationOutputSchema = z.object({
      modules: z.array(CompetencyModuleOutputSchema).min(minModules).max(maxModules),
      rubricCalibrationNotes: z
        .string()
        .min(20)
        .max(600)
        .describe("Concise seniority and role bar calibration notes for the post-call scorer"),
      ...(input.setupMode === "tailored"
        ? {
            jdSummary: z.object({
              mustHaveSkills: z.array(z.string()).min(1).max(8),
              keyResponsibilities: z.array(z.string()).min(1).max(6),
              resumeGaps: z.array(z.string()).max(5),
            }),
          }
        : {}),
    });

    const profileContext = candidateProfile
      ? `Candidate Profile:
- Headline: ${candidateProfile.headline}
- Years Experience: ${candidateProfile.yearsExperience ?? "Not specified"}
- Skills: ${candidateProfile.skills.join(", ")}
- Experience Summary: ${candidateProfile.experienceSummary.join(" | ")}
- Projects Summary: ${candidateProfile.projectsSummary.join(" | ")}`
      : "Candidate Profile: Not provided.";

    const jdContext =
      input.setupMode === "tailored" && input.jdText
        ? `Job Description:\n${input.jdText}`
        : `Curated Track: ${input.trackId}`;

    const { object: generated } = await generateObject({
      model: google("gemini-3.5-flash-lite"),
      schema: PlanGenerationOutputSchema,
      system: `You are a principal engineering interviewer designing a structured, voice-first Interview Plan.
Follow these strict rules:
1. Generate ${minModules} to ${maxModules} ordered Competency Modules (target ~${defaultModuleDurationSec}s each) tailored to the role, level (${input.level}), and interview type (${input.interviewType}).
2. Across all modules, ensure balanced coverage of the 6 canonical Assessment Zones: ${ASSESSMENT_ZONES.join(", ")}.
3. Every anchorQuestion MUST be voice-safe plain spoken English: NO markdown (*, #, \`, _), NO slashes (/), NO bullet lists, NO code snippets, NO special symbols. Keep each anchorQuestion concise and natural to speak aloud.
4. When a Candidate Profile is provided, tailor probeAngles to verify claimed projects/experience and probe any resume gaps against the target bar.`,
      prompt: `Create an Interview Plan for:
- Setup Mode: ${input.setupMode}
- Role: ${input.role}
- Seniority Level: ${input.level}
- Interview Type: ${input.interviewType}
- Duration Preset: ${input.durationPreset} (${isQuickDrill ? "~8 minutes, 2-3 modules" : "~15 minutes, 4-5 modules"})
- Tech Stack: ${input.techstack.length > 0 ? input.techstack.join(", ") : "General"}

${jdContext}

${profileContext}`,
    });

    const normalizedModules = generated.modules.map((mod, index) => ({
      ...mod,
      id: `mod-${index + 1}`,
      anchorQuestion: sanitizeVoiceQuestion(mod.anchorQuestion),
    }));

    const coverImage = getRandomInterviewCover();
    const createdAt = new Date().toISOString();

    const interviewDoc: Record<string, unknown> = {
      userId: user.id,
      setupMode: input.setupMode,
      ...(input.trackId ? { trackId: input.trackId } : {}),
      role: input.role,
      level: input.level,
      interviewType: input.interviewType,
      durationPreset: input.durationPreset,
      techstack: input.techstack,
      ...(input.setupMode === "tailored" && input.jdText
        ? { jdText: input.jdText.slice(0, 8000) }
        : {}),
      ...("jdSummary" in generated && generated.jdSummary
        ? { jdSummary: generated.jdSummary }
        : {}),
      usedCandidateProfile: Boolean(candidateProfile),
      plan: {
        version: 1,
        modules: normalizedModules,
        rubricCalibrationNotes: generated.rubricCalibrationNotes,
      },
      coverImage,
      createdAt,
      // Compatibility fields for legacy [id] page until M4
      type: input.interviewType,
      questions: normalizedModules.map((m) => m.anchorQuestion),
      finalized: true,
    };

    const docRef = await db.collection("interviews").add(interviewDoc);

    return Response.json(
      { success: true, interviewId: docRef.id },
      { status: 201 }
    );
  } catch (error) {
    console.error("[POST /api/interviews/generate] Error:", error);
    return Response.json(
      { success: false, error: "Failed to generate interview plan." },
      { status: 500 }
    );
  }
}
