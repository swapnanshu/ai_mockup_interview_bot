import { describe, expect, it } from "vitest";
import type { Turn } from "@/lib/schemas/scoring";
import { verifyEvidenceQuotes, type ZoneWithQuotes } from "../quoteVerifier";

const sampleTranscript: Turn[] = [
  {
    turnId: "t-001",
    role: "assistant",
    content: "Walk me through how you scaled your API caching layer.",
    timestampMs: 1000,
    moduleId: "mod-1",
  },
  {
    turnId: "t-002",
    role: "user",
    content:
      "We introduced Redis in front of PostgreSQL, used a 5-minute TTL, and added circuit breakers for cache stampedes.",
    timestampMs: 12000,
    moduleId: "mod-1",
  },
  {
    turnId: "t-003",
    role: "user",
    content:
      "I personally owned the migration script and rolled it out across three regions without downtime.",
    timestampMs: 45000,
    moduleId: "mod-2",
  },
];

describe("verifyEvidenceQuotes", () => {
  it("keeps verbatim and punctuation/casing-variant quotes on user turns", () => {
    const zones: ZoneWithQuotes[] = [
      {
        evidenceQuotes: [
          {
            turnId: "t-002",
            quote: "introduced redis in front of postgresql",
            polarity: "positive",
            note: "Demonstrates concrete caching architecture.",
          },
          {
            turnId: "t-003",
            quote: "I personally owned the migration script, and rolled it out across three regions!",
            polarity: "positive",
            note: "Shows clear personal ownership.",
          },
        ],
      },
    ];

    const result = verifyEvidenceQuotes(zones, sampleTranscript);
    expect(result.unverifiedQuotesDropped).toBe(0);
    expect(result.verifiedZones[0].evidenceQuotes).toHaveLength(2);
  });

  it("accepts quotes with >= 80% ordered token match", () => {
    const zones: ZoneWithQuotes[] = [
      {
        evidenceQuotes: [
          {
            turnId: "t-002",
            // 9 of 10 tokens match in order (90% >= 80%)
            quote:
              "introduced Redis in front of PostgreSQL used 5 minute TTL",
            polarity: "positive",
            note: "Minor filler word omitted.",
          },
        ],
      },
    ];

    const result = verifyEvidenceQuotes(zones, sampleTranscript);
    expect(result.unverifiedQuotesDropped).toBe(0);
    expect(result.verifiedZones[0].evidenceQuotes).toHaveLength(1);
  });

  it("drops quotes referencing a nonexistent turnId", () => {
    const zones: ZoneWithQuotes[] = [
      {
        evidenceQuotes: [
          {
            turnId: "t-999",
            quote: "introduced Redis in front of PostgreSQL",
            polarity: "positive",
            note: "Hallucinated turnId.",
          },
        ],
      },
    ];

    const result = verifyEvidenceQuotes(zones, sampleTranscript);
    expect(result.unverifiedQuotesDropped).toBe(1);
    expect(result.verifiedZones[0].evidenceQuotes).toHaveLength(0);
  });

  it("drops quotes misattributed to an assistant turn", () => {
    const zones: ZoneWithQuotes[] = [
      {
        evidenceQuotes: [
          {
            turnId: "t-001",
            quote: "scaled your API caching layer",
            polarity: "positive",
            note: "Interviewer words misattributed to candidate.",
          },
        ],
      },
    ];

    const result = verifyEvidenceQuotes(zones, sampleTranscript);
    expect(result.unverifiedQuotesDropped).toBe(1);
    expect(result.verifiedZones[0].evidenceQuotes).toHaveLength(0);
  });

  it("drops fabricated quotes that do not match the cited user turn", () => {
    const zones: ZoneWithQuotes[] = [
      {
        evidenceQuotes: [
          {
            turnId: "t-002",
            quote: "We deployed Kafka consumers on Kubernetes with DynamoDB streams.",
            polarity: "gap",
            note: "Completely fabricated quote.",
          },
          {
            turnId: "t-003",
            quote: "rolled it out across three regions without downtime",
            polarity: "positive",
            note: "Real quote.",
          },
        ],
      },
    ];

    const result = verifyEvidenceQuotes(zones, sampleTranscript);
    expect(result.unverifiedQuotesDropped).toBe(1);
    expect(result.verifiedZones[0].evidenceQuotes).toHaveLength(1);
    expect(result.verifiedZones[0].evidenceQuotes[0].turnId).toBe("t-003");
  });
});
