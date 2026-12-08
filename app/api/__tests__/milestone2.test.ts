import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";
import fs from "node:fs";
import path from "node:path";

// ── Mock Firebase Admin & Auth ────────────────────────────────────────
const mockDocs = new Map<string, Record<string, unknown>>();
let generatedDocCounter = 0;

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

function makeQuery(
  collectionName: string,
  filters: Array<{ field: string; value: unknown }> = [],
) {
  return {
    where: (field: string, _op: string, value: unknown) =>
      makeQuery(collectionName, [...filters, { field, value }]),
    get: vi.fn(async () => {
      const docs: Array<{ id: string; data: () => Record<string, unknown> }> = [];
      for (const [key, data] of mockDocs.entries()) {
        if (!key.startsWith(`${collectionName}/`)) continue;
        const matches = filters.every((f) => data[f.field] === f.value);
        if (matches) {
          docs.push({
            id: key.slice(collectionName.length + 1),
            data: () => data,
          });
        }
      }
      return { docs };
    }),
  };
}

vi.mock("@/firebase/admin", () => ({
  db: {
    collection: (name: string) => ({
      doc: (id?: string) => {
        const docId = id ?? `generated-${++generatedDocCounter}`;
        return makeDocRef(name, docId);
      },
      where: (field: string, op: string, value: unknown) =>
        makeQuery(name, [{ field, value }]),
    }),
  },
}));

const mockGetCurrentUser = vi.fn();
vi.mock("@/lib/actions/auth.actions", () => ({
  getCurrentUser: () => mockGetCurrentUser(),
}));

import { POST as createAttempt } from "@/app/api/attempts/route";
import { GET as getAttempt } from "@/app/api/attempts/[attemptId]/route";
import { GET as getInternalAttempt } from "@/app/api/internal/attempts/[attemptId]/route";
import { PATCH as patchCheckpoint } from "@/app/api/internal/attempts/[attemptId]/checkpoint/route";
import { POST as createLivekitToken } from "@/app/api/livekit/token/route";

describe("Milestone 2 API routes & package hygiene", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    mockDocs.clear();
    generatedDocCounter = 0;
    mockGetCurrentUser.mockReset();
    process.env.WORKER_API_SECRET = "test-worker-secret-123";
    process.env.LIVEKIT_API_KEY = "devkey";
    process.env.LIVEKIT_API_SECRET = "secret_key_for_livekit_jwt_signing_32chars";
    process.env.NEXT_PUBLIC_LIVEKIT_URL = "wss://example.livekit.cloud";
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("removes ElevenLabs and includes OpenAI plugin in worker/package.json", () => {
    const pkgPath = path.resolve(process.cwd(), "worker", "package.json");
    const raw = fs.readFileSync(pkgPath, "utf8");
    expect(raw).not.toContain("@livekit/agents-plugin-elevenlabs");
    const pkg = JSON.parse(raw);
    expect(pkg.dependencies["@livekit/agents-plugin-openai"]).toBeTruthy();
    expect(pkg.dependencies["@livekit/agents-plugin-deepgram"]).toBeTruthy();
  });

  describe("POST /api/attempts", () => {
    it("returns 401 when unauthenticated", async () => {
      mockGetCurrentUser.mockResolvedValue(null);
      const req = new NextRequest("http://localhost:3000/api/attempts", {
        method: "POST",
        body: JSON.stringify({ interviewId: "int-1" }),
      });
      const res = await createAttempt(req);
      expect(res.status).toBe(401);
    });

    it("returns 403 when user does not own interview", async () => {
      mockGetCurrentUser.mockResolvedValue({ id: "user-b", name: "Bob" });
      mockDocs.set("interviews/int-1", { id: "int-1", userId: "user-a" });

      const req = new NextRequest("http://localhost:3000/api/attempts", {
        method: "POST",
        body: JSON.stringify({ interviewId: "int-1" }),
      });
      const res = await createAttempt(req);
      expect(res.status).toBe(403);
    });

    it("creates immutable attempts with incrementing attemptNumber", async () => {
      mockGetCurrentUser.mockResolvedValue({ id: "user-a", name: "Alice" });
      mockDocs.set("interviews/int-1", { id: "int-1", userId: "user-a" });

      const req1 = new NextRequest("http://localhost:3000/api/attempts", {
        method: "POST",
        body: JSON.stringify({ interviewId: "int-1" }),
      });
      const res1 = await createAttempt(req1);
      expect(res1.status).toBe(201);
      const body1 = await res1.json();
      expect(body1.attemptNumber).toBe(1);
      expect(body1.attemptId).toBeTruthy();

      const stored1 = mockDocs.get(`attempts/${body1.attemptId}`);
      expect(stored1?.status).toBe("in_progress");
      expect(stored1?.transcript).toEqual([]);
      expect(stored1?.nudges).toEqual([]);

      const req2 = new NextRequest("http://localhost:3000/api/attempts", {
        method: "POST",
        body: JSON.stringify({ interviewId: "int-1" }),
      });
      const res2 = await createAttempt(req2);
      expect(res2.status).toBe(201);
      const body2 = await res2.json();
      expect(body2.attemptNumber).toBe(2);
    });
  });

  describe("GET /api/attempts/[attemptId]", () => {
    it("enforces auth and ownership", async () => {
      mockDocs.set("attempts/att-1", {
        id: "att-1",
        interviewId: "int-1",
        userId: "user-a",
        attemptNumber: 1,
        status: "in_progress",
        startedAt: "2026-12-08T00:00:00.000Z",
        transcript: [],
        nudges: [],
      });

      mockGetCurrentUser.mockResolvedValue(null);
      const unauthRes = await getAttempt(
        new NextRequest("http://localhost:3000/api/attempts/att-1"),
        { params: Promise.resolve({ attemptId: "att-1" }) },
      );
      expect(unauthRes.status).toBe(401);

      mockGetCurrentUser.mockResolvedValue({ id: "user-b", name: "Bob" });
      const forbiddenRes = await getAttempt(
        new NextRequest("http://localhost:3000/api/attempts/att-1"),
        { params: Promise.resolve({ attemptId: "att-1" }) },
      );
      expect(forbiddenRes.status).toBe(403);

      mockGetCurrentUser.mockResolvedValue({ id: "user-a", name: "Alice" });
      const okRes = await getAttempt(
        new NextRequest("http://localhost:3000/api/attempts/att-1"),
        { params: Promise.resolve({ attemptId: "att-1" }) },
      );
      expect(okRes.status).toBe(200);
      const data = await okRes.json();
      expect(data.id).toBe("att-1");
      expect(data.status).toBe("in_progress");
    });
  });

  describe("Worker internal endpoints", () => {
    beforeEach(() => {
      mockDocs.set("users/user-a", { name: "Alice", email: "alice@example.com" });
      mockDocs.set("interviews/int-1", {
        id: "int-1",
        userId: "user-a",
        role: "Backend Engineer",
        level: "mid",
        interviewType: "technical",
        durationPreset: "quick_drill",
        plan: { version: 1, modules: [], rubricCalibrationNotes: "Mid bar" },
      });
      mockDocs.set("attempts/att-1", {
        id: "att-1",
        interviewId: "int-1",
        userId: "user-a",
        attemptNumber: 1,
        status: "in_progress",
        startedAt: "2026-12-08T00:00:00.000Z",
        transcript: [],
        nudges: [],
      });
    });

    it("rejects GET /api/internal/attempts/[id] without valid x-worker-secret", async () => {
      const resNoHeader = await getInternalAttempt(
        new NextRequest("http://localhost:3000/api/internal/attempts/att-1"),
        { params: Promise.resolve({ attemptId: "att-1" }) },
      );
      expect(resNoHeader.status).toBe(401);

      const resBadHeader = await getInternalAttempt(
        new NextRequest("http://localhost:3000/api/internal/attempts/att-1", {
          headers: { "x-worker-secret": "wrong-secret" },
        }),
        { params: Promise.resolve({ attemptId: "att-1" }) },
      );
      expect(resBadHeader.status).toBe(401);
    });

    it("returns { attempt, interview, userName } for valid x-worker-secret", async () => {
      const res = await getInternalAttempt(
        new NextRequest("http://localhost:3000/api/internal/attempts/att-1", {
          headers: { "x-worker-secret": "test-worker-secret-123" },
        }),
        { params: Promise.resolve({ attemptId: "att-1" }) },
      );
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.attempt.id).toBe("att-1");
      expect(body.interview.id).toBe("int-1");
      expect(body.userName).toBe("Alice");
    });

    it("rejects PATCH /api/internal/attempts/[id]/checkpoint without valid secret", async () => {
      const res = await patchCheckpoint(
        new NextRequest(
          "http://localhost:3000/api/internal/attempts/att-1/checkpoint",
          {
            method: "PATCH",
            body: JSON.stringify({ transcript: [], nudges: [], durationSec: 12 }),
          },
        ),
        { params: Promise.resolve({ attemptId: "att-1" }) },
      );
      expect(res.status).toBe(401);
    });

    it("persists validated checkpoint updates on PATCH", async () => {
      const res = await patchCheckpoint(
        new NextRequest(
          "http://localhost:3000/api/internal/attempts/att-1/checkpoint",
          {
            method: "PATCH",
            headers: { "x-worker-secret": "test-worker-secret-123" },
            body: JSON.stringify({
              transcript: [
                {
                  turnId: "t-001",
                  role: "user",
                  content: "I used Redis for caching.",
                  timestampMs: 5000,
                  moduleId: "mod-1",
                },
              ],
              nudges: [{ moduleId: "mod-1", turnId: "t-001", reason: "hint" }],
              durationSec: 45,
            }),
          },
        ),
        { params: Promise.resolve({ attemptId: "att-1" }) },
      );
      expect(res.status).toBe(200);
      const stored = mockDocs.get("attempts/att-1");
      expect(stored?.durationSec).toBe(45);
      expect((stored?.transcript as unknown[]).length).toBe(1);
      expect((stored?.nudges as unknown[]).length).toBe(1);
      expect(typeof stored?.lastCheckpointAt).toBe("string");
    });
  });

  describe("POST /api/livekit/token", () => {
    it("embeds only lightweight ID metadata (<300 bytes) and enables canPublishData", async () => {
      mockGetCurrentUser.mockResolvedValue({ id: "user-a", name: "Alice" });
      mockDocs.set("interviews/int-1", { id: "int-1", userId: "user-a" });
      mockDocs.set("attempts/att-1", {
        id: "att-1",
        interviewId: "int-1",
        userId: "user-a",
      });

      const req = new NextRequest("http://localhost:3000/api/livekit/token", {
        method: "POST",
        body: JSON.stringify({ interviewId: "int-1", attemptId: "att-1" }),
      });
      const res = await createLivekitToken(req);
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.token).toBeTruthy();

      // Decode JWT payload (header.payload.sig)
      const payloadJson = Buffer.from(
        body.token.split(".")[1],
        "base64url",
      ).toString("utf8");
      const claims = JSON.parse(payloadJson);

      expect(claims.video?.canPublishData).toBe(true);
      const agentDispatch = claims.roomConfig?.agents?.[0];
      expect(agentDispatch?.agentName).toBe("interview_bot");

      const metadataStr: string = agentDispatch?.metadata ?? "";
      expect(Buffer.byteLength(metadataStr, "utf8")).toBeLessThan(300);

      const metadataObj = JSON.parse(metadataStr);
      expect(metadataObj).toEqual({
        interviewId: "int-1",
        attemptId: "att-1",
        userId: "user-a",
        userName: "Alice",
      });
      expect(metadataObj).not.toHaveProperty("questions");
      expect(metadataObj).not.toHaveProperty("mode");
    });

    it("rejects mismatched attemptId / interviewId", async () => {
      mockGetCurrentUser.mockResolvedValue({ id: "user-a", name: "Alice" });
      mockDocs.set("interviews/int-1", { id: "int-1", userId: "user-a" });
      mockDocs.set("attempts/att-other", {
        id: "att-other",
        interviewId: "int-2",
        userId: "user-a",
      });

      const req = new NextRequest("http://localhost:3000/api/livekit/token", {
        method: "POST",
        body: JSON.stringify({ interviewId: "int-1", attemptId: "att-other" }),
      });
      const res = await createLivekitToken(req);
      expect(res.status).toBe(400);
    });
  });
});
