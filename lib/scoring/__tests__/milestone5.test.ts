import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

// ── Mock Firestore Admin ──────────────────────────────────────────────
const mockDocs = new Map<string, Record<string, unknown>>();

function makeDocRef(collectionName: string, id: string) {
  const key = `${collectionName}/${id}`;
  return {
    id,
    get: vi.fn(async () => ({
      id,
      exists: mockDocs.has(key),
      data: () => mockDocs.get(key),
    })),
    set: vi.fn(async (data: Record<string, unknown>) => {
      mockDocs.set(key, { ...data });
    }),
    update: vi.fn(async (partial: Record<string, unknown>) => {
      const prev = mockDocs.get(key) ?? {};
      mockDocs.set(key, { ...prev, ...partial });
    }),
  };
}

vi.mock("@/firebase/admin", () => ({
  db: {
    collection: (name: string) => ({
      doc: (id: string) => makeDocRef(name, id),
    }),
  },
}));

// ── Mock Auth ─────────────────────────────────────────────────────────
const mockGetCurrentUser = vi.fn();
vi.mock("@/lib/actions/auth.actions", () => ({
  getCurrentUser: () => mockGetCurrentUser(),
}));

// ── Mock AI SDK generateObject ────────────────────────────────────────
const mockGenerateObject = vi.fn();
vi.mock("ai", () => ({
  generateObject: (...args: unknown[]) => mockGenerateObject(...args),
}));

import { scoreAttempt } from "@/lib/scoring/scoreAttempt";
import { POST as submitFeedback } from "@/app/api/interviews/feedback/route";
import { POST as retryScoring } from "@/app/api/attempts/[attemptId]/retry-scoring/route";
import { ASSESSMENT_ZONE_NAMES } from "@/lib/schemas/scoring";

function makeValidLLMOutput(overrides?: Partial<Record<string, unknown>>) {
  return {
    zoneScores: [
      {
        name: "Technical & Domain Mastery",
        score: 85,
        summary: "Strong grasp of caching and database indexing.",
        evidenceQuotes: [
          {
            turnId: "t-002",
            quote: "I used Redis write-through caching to cut p99 latency",
            polarity: "positive",
            note: "Demonstrates concrete caching experience.",
          },
          {
            turnId: "t-999",
            quote: "Fabricated quote that does not exist",
            polarity: "gap",
            note: "Should be dropped by quoteVerifier.",
          },
        ],
        missingSignals: ["Did not mention cache invalidation TTL strategy."],
        sampleRewrite:
          "At my last role, I paired Redis write-through caching with a 5-minute jittered TTL to prevent thundering herds.",
      },
      {
        name: "Problem Solving & Structured Thinking",
        score: 75,
        summary: "Clear decomposition of the bottleneck.",
        evidenceQuotes: [
          {
            turnId: "t-004",
            quote: "First I profiled slow queries before adding any indexes",
            polarity: "positive",
            note: "Good diagnostic sequence.",
          },
        ],
        missingSignals: ["Could have quantified read-to-write ratio earlier."],
        sampleRewrite:
          "Before indexing, I measured our 80/20 read-write ratio using pg_stat_statements.",
      },
      {
        name: "Impact, Ownership & Experience Depth",
        score: 80,
        summary: "Clear personal ownership.",
        evidenceQuotes: [],
        missingSignals: ["Mention team size or rollout scope."],
        sampleRewrite: "I led the rollout across 3 backend services.",
      },
      {
        name: "Communication & Clarity",
        score: 70,
        summary: "Concise explanations.",
        evidenceQuotes: [],
        missingSignals: ["Signpost trade-offs upfront."],
        sampleRewrite: "There are two trade-offs here: consistency and cost.",
      },
      {
        name: "Probing Resilience & Adaptability",
        score: 90,
        summary: "Handled follow-up pushback well.",
        evidenceQuotes: [],
        missingSignals: ["Consider cold-start failure mode."],
        sampleRewrite: "If Redis is cold, we fall back to read-replicas with rate limiting.",
      },
      {
        name: "Role & Level Readiness",
        score: null,
        summary: "Not evaluated in this short drill.",
        evidenceQuotes: [],
        missingSignals: [],
        sampleRewrite: null,
      },
    ],
    strengths: ["Strong practical caching knowledge", "Structured debugging"],
    areasForImprovement: ["Quantify trade-offs earlier"],
    finalAssessment: "Solid mid-level backend performance.",
    ...overrides,
  };
}

describe("Milestone 5: Evidence-backed 6-zone scoring pipeline & routes", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    mockDocs.clear();
    mockGetCurrentUser.mockReset();
    mockGenerateObject.mockReset();
    process.env.WORKER_API_SECRET = "test-worker-secret-123";

    mockDocs.set("interviews/int-1", {
      id: "int-1",
      userId: "user-1",
      role: "Backend Engineer",
      level: "mid",
      interviewType: "technical",
      durationPreset: "quick_drill",
      techstack: ["Node.js", "Redis", "PostgreSQL"],
      plan: {
        version: 1,
        rubricCalibrationNotes: "Focus on latency and data modeling.",
        modules: [
          {
            id: "mod-1",
            title: "Caching & Latency",
            anchorQuestion: "Tell me about a time you improved API latency.",
            targetZones: ["Technical & Domain Mastery"],
            expectedSignals: ["Cache invalidation", "Metrics"],
            redFlags: ["No measurements"],
            probeAngles: ["Cold start"],
            targetDurationSec: 150,
          },
        ],
      },
    });
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("marks attempt incomplete with 0 LLM calls when under 60s or <2 substantive answers", async () => {
    mockDocs.set("attempts/att-short", {
      id: "att-short",
      interviewId: "int-1",
      userId: "user-1",
      attemptNumber: 1,
      status: "in_progress",
      startedAt: "2026-12-08T10:00:00.000Z",
      durationSec: 42,
      transcript: [
        {
          turnId: "t-001",
          role: "assistant",
          content: "Tell me about a time you improved API latency.",
          timestampMs: 1000,
          moduleId: "mod-1",
        },
        {
          turnId: "t-002",
          role: "user",
          content: "I used Redis caching.",
          timestampMs: 5000,
          moduleId: "mod-1",
        },
      ],
      nudges: [],
    });

    const result = await scoreAttempt("att-short");
    expect(result.success).toBe(true);
    expect(result.status).toBe("incomplete");
    expect(mockGenerateObject).not.toHaveBeenCalled();

    const saved = mockDocs.get("attempts/att-short");
    expect(saved?.status).toBe("incomplete");
    expect(saved?.feedback).toBeUndefined();
  });

  it("runs 1 LLM call, verifies quotes, handles Not Evaluated zones, and computes deterministic weighted score", async () => {
    mockDocs.set("attempts/att-full", {
      id: "att-full",
      interviewId: "int-1",
      userId: "user-1",
      attemptNumber: 1,
      status: "in_progress",
      startedAt: "2026-12-08T10:00:00.000Z",
      durationSec: 320,
      transcript: [
        {
          turnId: "t-001",
          role: "assistant",
          content: "Tell me about a time you improved API latency.",
          timestampMs: 1000,
          moduleId: "mod-1",
        },
        {
          turnId: "t-002",
          role: "user",
          content:
            "I used Redis write-through caching to cut p99 latency from 400ms to 45ms.",
          timestampMs: 8000,
          moduleId: "mod-1",
        },
        {
          turnId: "t-003",
          role: "assistant",
          content: "How did you diagnose the bottleneck?",
          timestampMs: 15000,
          moduleId: "mod-1",
        },
        {
          turnId: "t-004",
          role: "user",
          content:
            "First I profiled slow queries before adding any indexes on the orders table.",
          timestampMs: 25000,
          moduleId: "mod-1",
        },
      ],
      nudges: [],
    });

    mockGenerateObject.mockResolvedValueOnce({ object: makeValidLLMOutput() });

    const result = await scoreAttempt("att-full");
    expect(result.success).toBe(true);
    expect(result.status).toBe("ready");
    expect(mockGenerateObject).toHaveBeenCalledTimes(1);

    const saved = mockDocs.get("attempts/att-full") as Record<string, unknown>;
    expect(saved.status).toBe("ready");

    const feedback = saved.feedback as {
      totalScore: number;
      overallBand: string;
      unverifiedQuotesDropped: number;
      zoneScores: Array<{
        name: string;
        score: number | null;
        band: string | null;
        evidenceQuotes: Array<{ turnId: string }>;
      }>;
    };

    // 1 fabricated quote (t-999) was dropped
    expect(feedback.unverifiedQuotesDropped).toBe(1);
    expect(feedback.zoneScores).toHaveLength(6);
    expect(feedback.zoneScores.map((z) => z.name)).toEqual([...ASSESSMENT_ZONE_NAMES]);

    // Zone 1 only keeps verified quote t-002
    expect(feedback.zoneScores[0].evidenceQuotes).toHaveLength(1);
    expect(feedback.zoneScores[0].evidenceQuotes[0].turnId).toBe("t-002");

    // Zone 6 is Not Evaluated (score null -> band null)
    expect(feedback.zoneScores[5].score).toBeNull();
    expect(feedback.zoneScores[5].band).toBeNull();

    // Deterministic weighted average for technical:
    // Weights: Tech=0.30, Prob=0.25, Impact=0.05, Comm=0.10, Probing=0.15 (sum=0.85)
    // (85*0.30 + 75*0.25 + 80*0.05 + 70*0.10 + 90*0.15) / 0.85 = 68.75 / 0.85 = 80.88 -> 81
    expect(feedback.totalScore).toBe(81);
    expect(feedback.overallBand).toBe("Meets Bar");
  });

  it("sets status to failed with scoringError when Gemini throws", async () => {
    mockDocs.set("attempts/att-err", {
      id: "att-err",
      interviewId: "int-1",
      userId: "user-1",
      attemptNumber: 1,
      status: "in_progress",
      startedAt: "2026-12-08T10:00:00.000Z",
      durationSec: 180,
      transcript: [
        { turnId: "t-001", role: "user", content: "First substantive answer here", timestampMs: 1000, moduleId: "mod-1" },
        { turnId: "t-002", role: "user", content: "Second substantive answer here", timestampMs: 2000, moduleId: "mod-1" },
      ],
      nudges: [],
    });

    mockGenerateObject.mockRejectedValueOnce(new Error("429 Quota exceeded"));

    const result = await scoreAttempt("att-err");
    expect(result.success).toBe(false);
    expect(result.status).toBe("failed");

    const saved = mockDocs.get("attempts/att-err");
    expect(saved?.status).toBe("failed");
    expect(saved?.scoringError).toContain("429 Quota exceeded");
  });

  it("POST /api/interviews/feedback rejects missing worker secret with 401", async () => {
    const req = new NextRequest("http://localhost:3000/api/interviews/feedback", {
      method: "POST",
      body: JSON.stringify({ attemptId: "att-1", transcript: [] }),
    });
    const res = await submitFeedback(req);
    expect(res.status).toBe(401);
  });

  it("POST /api/attempts/[attemptId]/retry-scoring enforces auth, ownership, failed status, and retries scoring", async () => {
    mockDocs.set("attempts/att-retry", {
      id: "att-retry",
      interviewId: "int-1",
      userId: "user-1",
      attemptNumber: 1,
      status: "ready",
      startedAt: "2026-12-08T10:00:00.000Z",
      durationSec: 180,
      transcript: [
        { turnId: "t-002", role: "user", content: "I used Redis write-through caching to cut p99 latency", timestampMs: 1000, moduleId: "mod-1" },
        { turnId: "t-004", role: "user", content: "First I profiled slow queries before adding any indexes", timestampMs: 2000, moduleId: "mod-1" },
      ],
      nudges: [],
    });

    // Unauthenticated -> 401
    mockGetCurrentUser.mockResolvedValueOnce(null);
    let res = await retryScoring(
      new NextRequest("http://localhost:3000/api/attempts/att-retry/retry-scoring", { method: "POST" }),
      { params: Promise.resolve({ attemptId: "att-retry" }) },
    );
    expect(res.status).toBe(401);

    // Wrong owner -> 403
    mockGetCurrentUser.mockResolvedValueOnce({ id: "user-other" });
    res = await retryScoring(
      new NextRequest("http://localhost:3000/api/attempts/att-retry/retry-scoring", { method: "POST" }),
      { params: Promise.resolve({ attemptId: "att-retry" }) },
    );
    expect(res.status).toBe(403);

    // Not failed -> 409
    mockGetCurrentUser.mockResolvedValueOnce({ id: "user-1" });
    res = await retryScoring(
      new NextRequest("http://localhost:3000/api/attempts/att-retry/retry-scoring", { method: "POST" }),
      { params: Promise.resolve({ attemptId: "att-retry" }) },
    );
    expect(res.status).toBe(409);

    // Failed -> retries and succeeds (200)
    mockDocs.set("attempts/att-retry", {
      ...mockDocs.get("attempts/att-retry"),
      status: "failed",
      scoringError: "Previous error",
    });
    mockGetCurrentUser.mockResolvedValueOnce({ id: "user-1" });
    mockGenerateObject.mockResolvedValueOnce({ object: makeValidLLMOutput() });

    res = await retryScoring(
      new NextRequest("http://localhost:3000/api/attempts/att-retry/retry-scoring", { method: "POST" }),
      { params: Promise.resolve({ attemptId: "att-retry" }) },
    );
    expect(res.status).toBe(200);
    expect(mockDocs.get("attempts/att-retry")?.status).toBe("ready");
  });
});
