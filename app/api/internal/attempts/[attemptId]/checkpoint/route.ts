import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/firebase/admin";
import { LoggedNudgeSchema, TurnSchema } from "@/lib/schemas/scoring";
import { verifyWorkerSecret } from "@/lib/workerAuth";

export const dynamic = "force-dynamic";

const CheckpointBodySchema = z.object({
  transcript: z.array(TurnSchema),
  nudges: z.array(LoggedNudgeSchema).default([]),
  durationSec: z.number().nonnegative(),
  lastCheckpointAt: z.string().min(1).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ attemptId: string }> },
) {
  if (!verifyWorkerSecret(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { attemptId } = await context.params;
  if (!attemptId?.trim()) {
    return NextResponse.json({ error: "attemptId is required" }, { status: 400 });
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = CheckpointBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Invalid checkpoint payload",
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  try {
    const attemptRef = db.collection("attempts").doc(attemptId);
    const attemptSnap = await attemptRef.get();
    if (!attemptSnap.exists) {
      return NextResponse.json({ error: "Attempt not found" }, { status: 404 });
    }

    const lastCheckpointAt =
      parsed.data.lastCheckpointAt ?? new Date().toISOString();

    await attemptRef.update({
      transcript: parsed.data.transcript,
      nudges: parsed.data.nudges,
      durationSec: parsed.data.durationSec,
      lastCheckpointAt,
    });

    return NextResponse.json(
      { success: true, attemptId, lastCheckpointAt },
      { status: 200 },
    );
  } catch (err) {
    console.error("[PATCH /api/internal/attempts/[attemptId]/checkpoint]", err);
    return NextResponse.json(
      { error: "Failed to persist checkpoint" },
      { status: 500 },
    );
  }
}
