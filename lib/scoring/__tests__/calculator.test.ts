import { describe, expect, it } from "vitest";
import {
  ZONE_WEIGHT_PRESETS,
  computeWeightedTotalScore,
  isAttemptIncomplete,
  scoreToBand,
  type ZoneScoreInput,
} from "../calculator";

describe("ZONE_WEIGHT_PRESETS", () => {
  it("sums to 1.00 for every interviewType", () => {
    for (const preset of Object.values(ZONE_WEIGHT_PRESETS)) {
      const sum = Object.values(preset).reduce((acc, w) => acc + w, 0);
      expect(sum).toBeCloseTo(1, 6);
    }
  });
});

describe("computeWeightedTotalScore", () => {
  it("computes exact weighted average when all 6 zones are evaluated (technical)", () => {
    const zones: ZoneScoreInput[] = [
      { name: "Technical & Domain Mastery", score: 80 }, // 0.30 -> 24
      { name: "Problem Solving & Structured Thinking", score: 70 }, // 0.25 -> 17.5
      { name: "Probing Resilience & Adaptability", score: 90 }, // 0.15 -> 13.5
      { name: "Role & Level Readiness", score: 60 }, // 0.15 -> 9
      { name: "Communication & Clarity", score: 85 }, // 0.10 -> 8.5
      { name: "Impact, Ownership & Experience Depth", score: 50 }, // 0.05 -> 2.5
    ];
    // 24 + 17.5 + 13.5 + 9 + 8.5 + 2.5 = 75
    expect(computeWeightedTotalScore(zones, "technical")).toBe(75);
  });

  it("renormalizes weights when some zones are Not Evaluated (null)", () => {
    const zones: ZoneScoreInput[] = [
      { name: "Technical & Domain Mastery", score: 80 }, // 0.30
      { name: "Problem Solving & Structured Thinking", score: 60 }, // 0.25
      { name: "Probing Resilience & Adaptability", score: null },
      { name: "Role & Level Readiness", score: null },
      { name: "Communication & Clarity", score: null },
      { name: "Impact, Ownership & Experience Depth", score: null },
    ];
    // (80 * 0.30 + 60 * 0.25) / (0.30 + 0.25) = (24 + 15) / 0.55 = 70.909... -> 71
    expect(computeWeightedTotalScore(zones, "technical")).toBe(71);
  });

  it("excludes null zones in behavioral preset and renormalizes", () => {
    const zones: ZoneScoreInput[] = [
      { name: "Impact, Ownership & Experience Depth", score: 90 }, // 0.30
      { name: "Communication & Clarity", score: 80 }, // 0.25
      { name: "Role & Level Readiness", score: null },
      { name: "Probing Resilience & Adaptability", score: null },
      { name: "Problem Solving & Structured Thinking", score: 70 }, // 0.10
      { name: "Technical & Domain Mastery", score: null },
    ];
    // (90 * 0.30 + 80 * 0.25 + 70 * 0.10) / (0.30 + 0.25 + 0.10) = 54 / 0.65 = 83.076... -> 83
    expect(computeWeightedTotalScore(zones, "behavioral")).toBe(83);
  });

  it("returns 0 when all zones are null", () => {
    const zones: ZoneScoreInput[] = [
      { name: "Technical & Domain Mastery", score: null },
      { name: "Problem Solving & Structured Thinking", score: null },
      { name: "Impact, Ownership & Experience Depth", score: null },
      { name: "Communication & Clarity", score: null },
      { name: "Probing Resilience & Adaptability", score: null },
      { name: "Role & Level Readiness", score: null },
    ];
    expect(computeWeightedTotalScore(zones, "mixed")).toBe(0);
  });
});

describe("scoreToBand", () => {
  it("maps exact boundary values to canonical Hire-Bar Bands", () => {
    expect(scoreToBand(0)).toBe("Below Bar");
    expect(scoreToBand(49)).toBe("Below Bar");
    expect(scoreToBand(50)).toBe("Borderline");
    expect(scoreToBand(69)).toBe("Borderline");
    expect(scoreToBand(70)).toBe("Meets Bar");
    expect(scoreToBand(84)).toBe("Meets Bar");
    expect(scoreToBand(85)).toBe("Strong Hire");
    expect(scoreToBand(100)).toBe("Strong Hire");
  });
});

describe("isAttemptIncomplete", () => {
  const twoSubstantiveTurns = [
    { role: "assistant" as const, content: "Tell me about caching." },
    {
      role: "user" as const,
      content: "I used Redis write-through caching to reduce database load.",
    },
    { role: "assistant" as const, content: "How did you handle invalidation?" },
    {
      role: "user" as const,
      content: "We used TTL expiration paired with event-driven key eviction.",
    },
  ];

  it("returns true when duration is under 60 seconds even with 2+ answers", () => {
    expect(isAttemptIncomplete(twoSubstantiveTurns, 59)).toBe(true);
  });

  it("returns true when there are fewer than 2 substantive candidate turns", () => {
    const oneSubstantive = [
      {
        role: "user" as const,
        content: "I used Redis write-through caching in production.",
      },
      { role: "user" as const, content: "ok" },
    ];
    expect(isAttemptIncomplete(oneSubstantive, 120)).toBe(true);
  });

  it("ignores assistant turns when counting substantive candidate answers", () => {
    const mostlyAssistant = [
      { role: "assistant" as const, content: "Question one about architecture." },
      { role: "assistant" as const, content: "Question two about scaling." },
      {
        role: "user" as const,
        content: "We partitioned the Postgres table by tenant ID.",
      },
    ];
    expect(isAttemptIncomplete(mostlyAssistant, 120)).toBe(true);
  });

  it("returns false when duration >= 60s and >= 2 substantive candidate answers", () => {
    expect(isAttemptIncomplete(twoSubstantiveTurns, 60)).toBe(false);
    expect(isAttemptIncomplete(twoSubstantiveTurns, 480)).toBe(false);
  });
});
