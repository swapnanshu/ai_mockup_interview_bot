import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { generateObject } from "ai";

const google = createGoogleGenerativeAI({
  apiKey: process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GOOGLE_API_KEY,
});
import { NextRequest } from "next/server";
import { z } from "zod";

import { getCurrentUser } from "@/lib/actions/auth.actions";

const ParseJdRequestSchema = z.object({
  jdText: z
    .string()
    .trim()
    .min(30, "Please paste at least 30 characters of a Job Description.")
    .max(8000, "Job Description must be 8,000 characters or less."),
});

const ParseJdResponseSchema = z.object({
  role: z
    .string()
    .describe("Concise engineering role title inferred from the JD, e.g. 'Backend Engineer'"),
  level: z
    .enum(["entry", "mid", "senior"])
    .describe("Inferred seniority level: 'entry' (0-2 yrs), 'mid' (2-5 yrs), or 'senior' (5+ yrs / staff / lead)"),
  interviewType: z
    .enum(["technical", "behavioral", "mixed"])
    .describe("Best-fit interview focus based on the JD emphasis"),
  techstack: z
    .array(z.string())
    .max(10)
    .describe("Top 3-10 concrete technologies, languages, frameworks, or cloud tools mentioned in the JD"),
});

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json().catch(() => null);
    const parsed = ParseJdRequestSchema.safeParse(body);

    if (!parsed.success) {
      return Response.json(
        {
          success: false,
          error: parsed.error.issues[0]?.message || "Invalid Job Description.",
        },
        { status: 400 }
      );
    }

    const { object: inferred } = await generateObject({
      model: google("gemini-3.5-flash-lite"),
      schema: ParseJdResponseSchema,
      system:
        "You infer structured engineering interview metadata from a Job Description. Keep role concise and techstack limited to concrete technologies.",
      prompt: `Infer the target role, seniority level, interview type, and key tech stack from this Job Description:\n\n${parsed.data.jdText}`,
    });

    return Response.json({ success: true, inferred }, { status: 200 });
  } catch (error) {
    console.error("[POST /api/interviews/parse-jd] Error:", error);
    return Response.json(
      { success: false, error: "Failed to analyze Job Description." },
      { status: 500 }
    );
  }
}
