import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/firebase/admin";
import {
  EndReasonSchema,
  LoggedNudgeSchema,
  Turn,
  TurnSchema,
} from "@/lib/schemas/scoring";
import { scoreAttempt } from "@/lib/scoring/scoreAttempt";
import { verifyWorkerSecret } from "@/lib/workerAuth";

const SubmitFeedbackSchema = z.object({
  attemptId: z.string().min(1),
  interviewId: z.string().min(1).optional(),
  userId: z.string().min(1).optional(),
  transcript: z.array(TurnSchema),
  nudges: z.array(LoggedNudgeSchema).optional().default([]),
  durationSec: z.number().nonnegative().optional().default(0),
  endReason: EndReasonSchema.optional().default("completed"),
});

export async function POST(req: NextRequest) {
  if (!verifyWorkerSecret(req)) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 },
    );
  }

  try {
    const rawBody = await req.json().catch(() => null);
    const parsed = SubmitFeedbackSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid feedback payload",
          details: parsed.error.flatten(),
        },
        { status: 400 },
      );
    }

    const { attemptId, transcript, nudges, durationSec, endReason } = parsed.data;

    const attemptRef = db.collection("attempts").doc(attemptId);
    const attemptSnap = await attemptRef.get();
    if (!attemptSnap.exists) {
      return NextResponse.json(
        { success: false, error: "Attempt not found" },
        { status: 404 },
      );
    }

    const nowIso = new Date().toISOString();
    await attemptRef.update({
      transcript: transcript as Turn[],
      nudges,
      durationSec,
      endReason,
      endedAt: nowIso,
      lastCheckpointAt: nowIso,
    });

    const result = await scoreAttempt(attemptId);

    return NextResponse.json(result, {
      status: result.success ? 200 : 500,
    });
  } catch (err) {
    console.error("[POST /api/interviews/feedback]", err);
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}
