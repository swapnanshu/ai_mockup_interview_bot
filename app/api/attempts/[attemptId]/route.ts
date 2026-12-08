import { NextRequest, NextResponse } from "next/server";
import { db } from "@/firebase/admin";
import { getCurrentUser } from "@/lib/actions/auth.actions";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ attemptId: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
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

    const attemptData = attemptSnap.data();
    if (attemptData?.userId !== user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    return NextResponse.json(
      { id: attemptSnap.id, ...attemptData },
      { status: 200 },
    );
  } catch (err) {
    console.error("[GET /api/attempts/[attemptId]]", err);
    return NextResponse.json(
      { error: "Failed to fetch attempt" },
      { status: 500 },
    );
  }
}
