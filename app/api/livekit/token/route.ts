import { NextRequest, NextResponse } from "next/server";
import { AccessToken } from "livekit-server-sdk";
import { RoomAgentDispatch, RoomConfiguration } from "@livekit/protocol";
import { z } from "zod";
import { db } from "@/firebase/admin";
import { getCurrentUser } from "@/lib/actions/auth.actions";

export const dynamic = "force-dynamic";

const TokenRequestSchema = z.object({
  interviewId: z.string().trim().min(1, "interviewId is required"),
  attemptId: z.string().trim().min(1, "attemptId is required"),
});

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = TokenRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Invalid token request",
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  const { interviewId, attemptId } = parsed.data;

  const {
    LIVEKIT_API_KEY: apiKey,
    LIVEKIT_API_SECRET: apiSecret,
    NEXT_PUBLIC_LIVEKIT_URL: wsUrl,
  } = process.env;

  if (!apiKey || !apiSecret || !wsUrl) {
    return NextResponse.json(
      { error: "LiveKit credentials not configured on server." },
      { status: 500 },
    );
  }

  try {
    const [interviewSnap, attemptSnap] = await Promise.all([
      db.collection("interviews").doc(interviewId).get(),
      db.collection("attempts").doc(attemptId).get(),
    ]);

    if (!interviewSnap.exists) {
      return NextResponse.json({ error: "Interview not found" }, { status: 404 });
    }
    if (interviewSnap.data()?.userId !== user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (!attemptSnap.exists) {
      return NextResponse.json({ error: "Attempt not found" }, { status: 404 });
    }
    const attemptData = attemptSnap.data();
    if (attemptData?.userId !== user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (attemptData?.interviewId !== interviewId) {
      return NextResponse.json(
        { error: "Attempt does not belong to this interview" },
        { status: 400 },
      );
    }

    // Unique room name guarantees RoomAgentDispatch fires on a fresh room
    const roomName = `interview-${interviewId}-${attemptId}-${Date.now()}`;

    // Lightweight ID-only metadata (ADR 0007) — worker fetches full InterviewPlan server-side
    const agentMetadata = JSON.stringify({
      interviewId,
      attemptId,
      userId: user.id,
      userName: user.name,
    });

    const at = new AccessToken(apiKey, apiSecret, {
      identity: user.id,
      name: user.name,
      ttl: 3600,
    });

    at.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true, // Required for bidirectional control/state data channel (ADR 0008)
    });

    at.roomConfig = new RoomConfiguration({
      agents: [
        new RoomAgentDispatch({
          agentName: "interview_bot",
          metadata: agentMetadata,
        }),
      ],
    });

    const token = await at.toJwt();

    return NextResponse.json({
      token,
      serverUrl: wsUrl,
      roomName,
    });
  } catch (err) {
    console.error("[POST /api/livekit/token]", err);
    return NextResponse.json(
      { error: "Failed to generate LiveKit token" },
      { status: 500 },
    );
  }
}
