import type { InterviewType } from "@/lib/schemas/interview";
import type {
  AssessmentZoneName,
  HireBarBand,
  Turn,
} from "@/lib/schemas/scoring";

/**
 * Deterministic per-InterviewType zone weights (ADR 0005).
 * Each preset sums to 1.00 across the 6 canonical assessment zones.
 */
export const ZONE_WEIGHT_PRESETS: Record<
  InterviewType,
  Record<AssessmentZoneName, number>
> = {
  technical: {
    "Technical & Domain Mastery": 0.3,
    "Problem Solving & Structured Thinking": 0.25,
    "Probing Resilience & Adaptability": 0.15,
    "Role & Level Readiness": 0.15,
    "Communication & Clarity": 0.1,
    "Impact, Ownership & Experience Depth": 0.05,
  },
  behavioral: {
    "Impact, Ownership & Experience Depth": 0.3,
    "Communication & Clarity": 0.25,
    "Role & Level Readiness": 0.2,
    "Probing Resilience & Adaptability": 0.15,
    "Problem Solving & Structured Thinking": 0.1,
    "Technical & Domain Mastery": 0.0,
  },
  mixed: {
    "Technical & Domain Mastery": 0.2,
    "Problem Solving & Structured Thinking": 0.2,
    "Impact, Ownership & Experience Depth": 0.2,
    "Communication & Clarity": 0.15,
    "Probing Resilience & Adaptability": 0.15,
    "Role & Level Readiness": 0.1,
  },
};

export interface ZoneScoreInput {
  name: AssessmentZoneName;
  score: number | null;
}

function clampScore(score: number): number {
  return Math.max(0, Math.min(100, score));
}

/**
 * Computes deterministic weighted totalScore (0-100) over evaluated (non-null) zones.
 * Automatically renormalizes weights when any zone is null ("Not Evaluated").
 */
export function computeWeightedTotalScore(
  zones: ZoneScoreInput[],
  interviewType: InterviewType
): number {
  const weights = ZONE_WEIGHT_PRESETS[interviewType];
  const evaluated = zones.filter(
    (z): z is { name: AssessmentZoneName; score: number } =>
      z.score !== null && Number.isFinite(z.score)
  );

  if (evaluated.length === 0) {
    return 0;
  }

  const activeWeightSum = evaluated.reduce(
    (sum, zone) => sum + (weights[zone.name] ?? 0),
    0
  );

  if (activeWeightSum <= 0) {
    const simpleAvg =
      evaluated.reduce((sum, zone) => sum + clampScore(zone.score), 0) /
      evaluated.length;
    return Math.round(simpleAvg);
  }

  const weightedSum = evaluated.reduce((sum, zone) => {
    const normalizedWeight = (weights[zone.name] ?? 0) / activeWeightSum;
    return sum + clampScore(zone.score) * normalizedWeight;
  }, 0);

  return Math.round(clampScore(weightedSum));
}

/**
 * Maps a 0-100 numeric score to its canonical Hire-Bar Band (ADR 0005).
 */
export function scoreToBand(score: number): HireBarBand {
  if (score < 50) return "Below Bar";
  if (score < 70) return "Borderline";
  if (score < 85) return "Meets Bar";
  return "Strong Hire";
}

/**
 * Checks whether a candidate utterance is substantive enough to count as an answer.
 */
export function isSubstantiveCandidateTurn(content: string): boolean {
  const trimmed = content.trim();
  if (trimmed.length < 10) return false;
  const words = trimmed.split(/\s+/).filter(Boolean);
  return words.length >= 3;
}

/**
 * Enforces the Minimum-Evidence Threshold (ADR 0009):
 * Returns true if the attempt lasted <60s or had <2 substantive candidate answers.
 */
export function isAttemptIncomplete(
  transcript: Array<Pick<Turn, "role" | "content">>,
  durationSec: number
): boolean {
  if (!Number.isFinite(durationSec) || durationSec < 60) {
    return true;
  }

  const substantiveUserTurns = transcript.filter(
    (turn) => turn.role === "user" && isSubstantiveCandidateTurn(turn.content)
  );

  return substantiveUserTurns.length < 2;
}
