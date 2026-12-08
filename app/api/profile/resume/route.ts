import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { generateObject } from "ai";

const google = createGoogleGenerativeAI({
  apiKey: process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GOOGLE_API_KEY,
});
import { NextRequest } from "next/server";
import { z } from "zod";

import { db } from "@/firebase/admin";
import { getCurrentUser } from "@/lib/actions/auth.actions";
import {
  type CandidateProfile,
  CandidateProfileSchema,
  parsePastedResumeText,
  parseResumeFile,
} from "@/lib/resume/parseResume";

const ExtractedProfileSchema = z.object({
  headline: z
    .string()
    .describe("Concise professional headline, e.g. 'Full-Stack Software Engineer (React, Node.js)'"),
  yearsExperience: z
    .number()
    .min(0)
    .max(60)
    .optional()
    .describe("Estimated total years of professional software/engineering experience"),
  skills: z
    .array(z.string())
    .max(30)
    .describe("Core technical skills, languages, frameworks, and cloud/infra tools"),
  projectsSummary: z
    .array(z.string())
    .max(6)
    .describe(
      "Up to 6 concise bullets summarizing dedicated technical projects, open-source work, or key systems built. Do NOT put regular job roles here just to fill this list; return [] if no distinct projects are listed."
    ),
  experienceSummary: z
    .array(z.string())
    .min(1)
    .max(8)
    .describe(
      "Concise bullets covering EVERY job/role in the resume (latest, middle, and earliest roles—do not skip any role), including title, company, and measurable impact."
    ),
});

const PatchProfileSchema = z.object({
  headline: z.string().trim().min(1).max(160).optional(),
  yearsExperience: z.number().min(0).max(60).nullable().optional(),
  skills: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
  projectsSummary: z.array(z.string().trim().min(1).max(500)).max(6).optional(),
  experienceSummary: z.array(z.string().trim().min(1).max(500)).max(8).optional(),
});

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const contentType = req.headers.get("content-type") || "";
    let parseResult;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");
      const pastedText = formData.get("pastedText");

      if (file instanceof File && file.size > 0) {
        parseResult = await parseResumeFile(file);
      } else if (typeof pastedText === "string") {
        parseResult = parsePastedResumeText(pastedText);
      } else {
        return Response.json(
          { success: false, error: "Please upload a PDF/DOCX file or paste your resume text." },
          { status: 400 }
        );
      }
    } else {
      const body = await req.json().catch(() => null);
      if (!body || typeof body.pastedText !== "string") {
        return Response.json(
          { success: false, error: "Invalid request body. Expected pastedText or multipart file." },
          { status: 400 }
        );
      }
      parseResult = parsePastedResumeText(body.pastedText);
    }

    if (!parseResult.ok) {
      const status =
        parseResult.code === "FILE_TOO_LARGE"
          ? 413
          : parseResult.code === "UNREADABLE_RESUME"
            ? 422
            : 400;
      return Response.json(
        { success: false, error: parseResult.error, code: parseResult.code },
        { status }
      );
    }

    const { object: extracted } = await generateObject({
      model: google("gemini-3.5-flash-lite"),
      schema: ExtractedProfileSchema,
      system:
        "You extract structured engineering candidate profiles from resume text. Be accurate, concise, and never invent experience or skills not present in the resume. Cover EVERY job role chronologically (latest, middle, and earliest) in experienceSummary without omitting any role, and keep regular job roles out of projectsSummary.",
      prompt: `Extract a structured Candidate Profile from the following resume text. Make sure every work experience role (including middle roles) is represented in experienceSummary:\n\n${parseResult.text}`,
    });

    const candidateProfile: CandidateProfile = CandidateProfileSchema.parse({
      headline: extracted.headline.slice(0, 160),
      ...(typeof extracted.yearsExperience === "number"
        ? { yearsExperience: extracted.yearsExperience }
        : {}),
      skills: extracted.skills
        .map((s) => s.trim().slice(0, 60))
        .filter(Boolean)
        .slice(0, 30),
      projectsSummary: extracted.projectsSummary
        .map((s) => s.trim().slice(0, 500))
        .filter(Boolean)
        .slice(0, 6),
      experienceSummary: extracted.experienceSummary
        .map((s) => s.trim().slice(0, 500))
        .filter(Boolean)
        .slice(0, 8),
      rawTextExcerpt: parseResult.text,
      sourceType: parseResult.sourceType,
      updatedAt: new Date().toISOString(),
    });

    await db
      .collection("users")
      .doc(user.id)
      .set({ candidateProfile }, { merge: true });

    return Response.json({ success: true, candidateProfile }, { status: 200 });
  } catch (error) {
    console.error("[POST /api/profile/resume] Error:", error);
    return Response.json(
      { success: false, error: "Failed to parse and save candidate profile." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json().catch(() => null);
    const parsed = PatchProfileSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        { success: false, error: "Invalid profile fields.", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const userSnap = await db.collection("users").doc(user.id).get();
    const existing = userSnap.data()?.candidateProfile as CandidateProfile | null | undefined;
    if (!existing) {
      return Response.json(
        { success: false, error: "No candidate profile found to update." },
        { status: 404 }
      );
    }

    const updates = parsed.data;
    const nextYears =
      updates.yearsExperience === null
        ? undefined
        : updates.yearsExperience ?? existing.yearsExperience;

    const candidateProfile: CandidateProfile = CandidateProfileSchema.parse({
      headline: updates.headline ?? existing.headline,
      ...(typeof nextYears === "number" ? { yearsExperience: nextYears } : {}),
      skills: updates.skills ?? existing.skills,
      projectsSummary: updates.projectsSummary ?? existing.projectsSummary,
      experienceSummary: updates.experienceSummary ?? existing.experienceSummary,
      rawTextExcerpt: existing.rawTextExcerpt,
      sourceType: existing.sourceType,
      updatedAt: new Date().toISOString(),
    });

    await db
      .collection("users")
      .doc(user.id)
      .set({ candidateProfile }, { merge: true });

    return Response.json({ success: true, candidateProfile }, { status: 200 });
  } catch (error) {
    console.error("[PATCH /api/profile/resume] Error:", error);
    return Response.json(
      { success: false, error: "Failed to update candidate profile." },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    await db
      .collection("users")
      .doc(user.id)
      .set({ candidateProfile: null }, { merge: true });

    return Response.json({ success: true }, { status: 200 });
  } catch (error) {
    console.error("[DELETE /api/profile/resume] Error:", error);
    return Response.json(
      { success: false, error: "Failed to delete candidate profile." },
      { status: 500 }
    );
  }
}
