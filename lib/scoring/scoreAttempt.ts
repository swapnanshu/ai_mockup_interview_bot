import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { generateObject } from "ai";

import { db } from "@/firebase/admin";
import type { InterviewDoc } from "@/lib/schemas/interview";
import {
  ASSESSMENT_ZONE_NAMES,
  AttemptFeedback,
  AttemptDoc,
  LoggedNudge,
  ScoringLLMOutputSchema,
  Turn,
  ZoneEvaluation,
} from "@/lib/schemas/scoring";
import {
  computeWeightedTotalScore,
  isAttemptIncomplete,
  scoreToBand,
} from "@/lib/scoring/calculator";
import { verifyEvidenceQuotes } from "@/lib/scoring/quoteVerifier";

const google = createGoogleGenerativeAI({
  apiKey: process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GOOGLE_API_KEY,
});

export interface ScoreAttemptResult {
  success: boolean;
  attemptId: string;
  status: "ready" | "incomplete" | "failed";
  error?: string;
}

function formatTranscriptForScoring(transcript: Turn[]): string {
  return transcript
    .map(
      (turn) =>
        `[${turn.turnId} | ${turn.moduleId} | ${turn.role}]: ${turn.content}`,
    )
    .join("\n");
}

function formatNudgesForScoring(nudges: LoggedNudge[]): string {
  if (!nudges || nudges.length === 0) {
    return "None (candidate answered without directional hints).";
  }
  return nudges
    .map((n) => `- Module ${n.moduleId} (at ${n.turnId}): ${n.reason}`)
    .join("\n");
}

function buildScoringPrompt(
  interview: InterviewDoc,
  transcript: Turn[],
  nudges: LoggedNudge[],
  durationSec: number,
): string {
  const modulesSummary = (interview.plan?.modules ?? [])
    .map(
      (m, idx) =>
        `${idx + 1}. [${m.id}] ${m.title}\n   Target Zones: ${m.targetZones.join(", ")}\n   Expected Signals: ${m.expectedSignals.join("; ")}\n   Red Flags: ${m.redFlags.join("; ")}`,
    )
    .join("\n");

  const jdContext = interview.jdSummary
    ? `Must-Have Skills: ${interview.jdSummary.mustHaveSkills.join(", ") || "N/A"}
Key Responsibilities: ${interview.jdSummary.keyResponsibilities.join("; ") || "N/A"}
Resume Gaps to Probe: ${interview.jdSummary.resumeGaps.join("; ") || "N/A"}`
    : "No JD summary provided (Curated Role Track).";

  return `Evaluate the candidate's mock interview performance across the 6 canonical Assessment Zones.

INTERVIEW CONTEXT:
- Target Role: ${interview.role}
- Seniority Level: ${interview.level}
- Interview Type: ${interview.interviewType}
- Duration Preset: ${interview.durationPreset} (actual duration: ${Math.round(durationSec)}s)
- Tech Stack: ${interview.techstack?.join(", ") || "General"}
- Rubric Calibration Notes: ${interview.plan?.rubricCalibrationNotes || "Calibrate strictly to role and seniority level."}

JOB DESCRIPTION / TRACK CONTEXT:
${jdContext}

INTERVIEW PLAN MODULES:
${modulesSummary || "Standard unstructured modules"}

LOGGED DIRECTIONAL NUDGES (account for assisted reasoning in relevant zones):
${formatNudgesForScoring(nudges)}

TURN-INDEXED TRANSCRIPT (format: [turnId | moduleId | role]: content):
${formatTranscriptForScoring(transcript)}

STRICT SCORING INSTRUCTIONS:
1. Return evaluations for ALL 6 canonical zones in exact order:
   1) "Technical & Domain Mastery"
   2) "Problem Solving & Structured Thinking"
   3) "Impact, Ownership & Experience Depth"
   4) "Communication & Clarity"
   5) "Probing Resilience & Adaptability"
   6) "Role & Level Readiness"
2. For any zone where the interview did not gather sufficient signal (for example, a short Quick Drill or early disconnect that never touched that dimension), set score to null ("Not Evaluated"), provide a brief summary explaining why it was not evaluated, return empty evidenceQuotes [], empty missingSignals [], and sampleRewrite: null. Do NOT fabricate a numeric score for unevaluated zones.
3. For every evaluated zone (score 0-100):
   - Provide 1 to 3 evidenceQuotes. Every evidenceQuote MUST cite an exact turnId from a "user" turn in the transcript above, and quote must be a verbatim excerpt from that user turn. Never cite assistant turns or invent quotes.
   - Provide 1 to 3 missingSignals calibrated to the target role, seniority level, and JD.
   - Provide 1 concise sampleRewrite grounded in the candidate's actual spoken context/experience (not a generic textbook answer).
4. Provide concise, actionable overall strengths, areasForImprovement, and a finalAssessment paragraph.`;
}

/**
 * Orchestrates single-pass 6-zone scoring for an Attempt (ADR 0002, ADR 0005, ADR 0009):
 * 1. Loads AttemptDoc + parent InterviewDoc
 * 2. Enforces Minimum-Evidence Threshold -> "incomplete" (0 LLM calls)
 * 3. Runs 1 strict generateObject call on gemini-2.5-flash
 * 4. Verifies every EvidenceQuote against persisted user turns
 * 5. Computes deterministic weighted totalScore & Hire-Bar Bands
 * 6. Persists feedback + status "ready" (or "failed" + scoringError)
 */
export async function scoreAttempt(attemptId: string): Promise<ScoreAttemptResult> {
  const attemptRef = db.collection("attempts").doc(attemptId);
  const attemptSnap = await attemptRef.get();

  if (!attemptSnap.exists) {
    return {
      success: false,
      attemptId,
      status: "failed",
      error: "Attempt not found",
    };
  }

  const attempt = {
    id: attemptSnap.id,
    ...attemptSnap.data(),
  } as AttemptDoc;

  const transcript = Array.isArray(attempt.transcript) ? attempt.transcript : [];
  const nudges = Array.isArray(attempt.nudges) ? attempt.nudges : [];
  const durationSec = attempt.durationSec ?? 0;

  if (isAttemptIncomplete(transcript, durationSec)) {
    await attemptRef.update({
      status: "incomplete",
      endedAt: attempt.endedAt ?? new Date().toISOString(),
      scoringError: "",
    });

    return {
      success: true,
      attemptId,
      status: "incomplete",
    };
  }

  await attemptRef.update({
    status: "scoring",
    scoringError: "",
  });

  try {
    const interviewSnap = await db
      .collection("interviews")
      .doc(attempt.interviewId)
      .get();

    if (!interviewSnap.exists) {
      throw new Error(`Parent interview ${attempt.interviewId} not found`);
    }

    const interview = {
      id: interviewSnap.id,
      ...interviewSnap.data(),
    } as InterviewDoc;

    const { object } = await generateObject({
      model: google("gemini-3.5-flash-lite"),
      schema: ScoringLLMOutputSchema,
      system:
        "You are a calibrated senior technical hiring bar-raiser. Evaluate strictly against the role, seniority level, JD, and persisted turn-indexed transcript. Never fabricate quotes or turnIds.",
      prompt: buildScoringPrompt(interview, transcript, nudges, durationSec),
    });

    // Normalize zones into canonical 6-zone order
    const zonesByName = new Map(object.zoneScores.map((z) => [z.name, z]));
    const orderedZones = ASSESSMENT_ZONE_NAMES.map((zoneName) => {
      const z = zonesByName.get(zoneName);
      if (!z) {
        return {
          name: zoneName,
          score: null,
          summary: "Not evaluated during this session.",
          evidenceQuotes: [],
          missingSignals: [],
          sampleRewrite: null,
        };
      }
      return z;
    });

    // Verify all evidence quotes against persisted user turns
    const { verifiedZones, unverifiedQuotesDropped } = verifyEvidenceQuotes(
      orderedZones,
      transcript,
    );

    // Attach deterministic Hire-Bar Band per zone
    const zoneScores: ZoneEvaluation[] = verifiedZones.map((zone) => {
      const clampedScore =
        zone.score === null
          ? null
          : Math.round(Math.max(0, Math.min(100, zone.score)));
      return {
        name: zone.name,
        score: clampedScore,
        band: clampedScore === null ? null : scoreToBand(clampedScore),
        summary: zone.summary,
        evidenceQuotes: zone.evidenceQuotes,
        missingSignals: zone.missingSignals,
        sampleRewrite: clampedScore === null ? null : zone.sampleRewrite,
      };
    });

    const totalScore = computeWeightedTotalScore(
      zoneScores,
      interview.interviewType ?? "mixed",
    );
    const overallBand = scoreToBand(totalScore);

    const feedback: AttemptFeedback = {
      totalScore,
      overallBand,
      zoneScores,
      strengths: object.strengths,
      areasForImprovement: object.areasForImprovement,
      finalAssessment: object.finalAssessment,
      scoredAt: new Date().toISOString(),
      unverifiedQuotesDropped,
    };

    await attemptRef.update({
      status: "ready",
      feedback,
      scoringError: "",
    });

    return {
      success: true,
      attemptId,
      status: "ready",
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown scoring error";
    console.error(`[scoreAttempt] Failed scoring attempt ${attemptId}:`, error);

    await attemptRef.update({
      status: "failed",
      scoringError: message,
    });

    return {
      success: false,
      attemptId,
      status: "failed",
      error: message,
    };
  }
}
