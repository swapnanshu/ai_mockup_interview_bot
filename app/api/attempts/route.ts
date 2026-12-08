import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/firebase/admin";
import { getCurrentUser } from "@/lib/actions/auth.actions";
import type { AttemptDoc } from "@/lib/schemas/scoring";

export const dynamic = "force-dynamic";

const CreateAttemptBodySchema = z.object({
  interviewId: z.string().trim().min(1, "interviewId is required"),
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

  const parsed = CreateAttemptBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Invalid request body",
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  const { interviewId } = parsed.data;

  try {
    const interviewSnap = await db.collection("interviews").doc(interviewId).get();
    if (!interviewSnap.exists) {
      return NextResponse.json({ error: "Interview not found" }, { status: 404 });
    }

    const interviewData = interviewSnap.data();
    if (interviewData?.userId !== user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const existingAttempts = await db
      .collection("attempts")
      .where("interviewId", "==", interviewId)
      .where("userId", "==", user.id)
      .get();

    const maxAttemptNumber = existingAttempts.docs.reduce(
      (max: number, doc: { data: () => Record<string, unknown> }) => {
        const num = Number(doc.data().attemptNumber ?? 0);
        return Number.isFinite(num) && num > max ? num : max;
      },
      0,
    );

    const attemptNumber = maxAttemptNumber + 1;
    const attemptRef = db.collection("attempts").doc();

    const attemptDoc: AttemptDoc = {
      id: attemptRef.id,
      interviewId,
      userId: user.id,
      attemptNumber,
      status: "in_progress",
      startedAt: new Date().toISOString(),
      transcript: [],
      nudges: [],
    };

    await attemptRef.set(attemptDoc);

    return NextResponse.json(
      { attemptId: attemptRef.id, attemptNumber },
      { status: 201 },
    );
  } catch (err) {
    console.error("[POST /api/attempts]", err);
    return NextResponse.json(
      { error: "Failed to create attempt" },
      { status: 500 },
    );
  }
}
