import { NextRequest, NextResponse } from "next/server";
import { createFeedback } from "@/lib/actions/general.actions";

export async function POST(req: NextRequest) {
  try {
    const { interviewId, userId, transcript, feedbackId } = await req.json();

    if (!interviewId || !userId || !Array.isArray(transcript)) {
      return NextResponse.json(
        { success: false, error: "Missing or invalid required fields" },
        { status: 400 },
      );
    }

    // Reuses the existing server action — zero changes to Gemini prompt or Firestore logic
    const result = await createFeedback({
      interviewId,
      userId,
      transcript,
      feedbackId,
    });

    return NextResponse.json(result, { status: result.success ? 200 : 500 });
  } catch (err) {
    console.error("[/api/interviews/feedback]", err);
    return NextResponse.json(
      { success: false, error: String(err) },
      { status: 500 },
    );
  }
}
