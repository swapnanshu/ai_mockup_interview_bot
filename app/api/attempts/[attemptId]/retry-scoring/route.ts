import { NextRequest, NextResponse } from "next/server";

import { db } from "@/firebase/admin";
import { getCurrentUser } from "@/lib/actions/auth.actions";
import { scoreAttempt } from "@/lib/scoring/scoreAttempt";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ attemptId: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { attemptId } = await context.params;
  if (!attemptId?.trim()) {
    return NextResponse.json(
      { error: "attemptId is required" },
      { status: 400 },
    );
  }

  try {
    const attemptSnap = await db.collection("attempts").doc(attemptId).get();
    if (!attemptSnap.exists) {
      return NextResponse.json({ error: "Attempt not found" }, { status: 404 });
    }

    const attemptData = attemptSnap.data();
    if (attemptData?.userId !== user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (attemptData?.status !== "failed") {
      return NextResponse.json(
        {
          error: `Retry scoring is only allowed when attempt status is "failed" (current: "${attemptData?.status}")`,
        },
        { status: 409 },
      );
    }

    const result = await scoreAttempt(attemptId);
    return NextResponse.json(result, { status: result.success ? 200 : 500 });
  } catch (err) {
    console.error("[POST /api/attempts/[attemptId]/retry-scoring]", err);
    return NextResponse.json(
      { error: "Failed to retry scoring" },
      { status: 500 },
    );
  }
}
