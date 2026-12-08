import { NextRequest, NextResponse } from "next/server";
import { db } from "@/firebase/admin";
import { verifyWorkerSecret } from "@/lib/workerAuth";

export const dynamic = "force-dynamic";

export async function GET(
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

  try {
    const attemptSnap = await db.collection("attempts").doc(attemptId).get();
    if (!attemptSnap.exists) {
      return NextResponse.json({ error: "Attempt not found" }, { status: 404 });
    }

    const attempt = { id: attemptSnap.id, ...attemptSnap.data() } as Record<
      string,
      unknown
    >;
    const interviewId = attempt.interviewId;
    if (typeof interviewId !== "string" || !interviewId) {
      return NextResponse.json(
        { error: "Attempt is missing interviewId" },
        { status: 500 },
      );
    }

    const [interviewSnap, userSnap] = await Promise.all([
      db.collection("interviews").doc(interviewId).get(),
      typeof attempt.userId === "string" && attempt.userId
        ? db.collection("users").doc(attempt.userId).get()
        : Promise.resolve(null),
    ]);

    if (!interviewSnap.exists) {
      return NextResponse.json(
        { error: "Interview not found" },
        { status: 404 },
      );
    }

    const interview = { id: interviewSnap.id, ...interviewSnap.data() };
    const userName =
      userSnap && userSnap.exists
        ? (userSnap.data()?.name as string | undefined)
        : undefined;

    return NextResponse.json(
      {
        attempt,
        interview,
        ...(userName ? { userName } : {}),
      },
      { status: 200 },
    );
  } catch (err) {
    console.error("[GET /api/internal/attempts/[attemptId]]", err);
    return NextResponse.json(
      { error: "Failed to fetch attempt context" },
      { status: 500 },
    );
  }
}
