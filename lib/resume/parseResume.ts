import mammoth from "mammoth";
import { extractText } from "unpdf";
import { z } from "zod";

export const MAX_RESUME_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_RESUME_TEXT_CHARS = 6000;
export const MIN_MEANINGFUL_TEXT_CHARS = 50;

export const CandidateProfileSchema = z.object({
  headline: z.string().min(1).max(160),
  yearsExperience: z.number().min(0).max(60).optional(),
  skills: z.array(z.string().min(1).max(60)).max(30),
  projectsSummary: z.array(z.string().min(1).max(500)).max(6),
  experienceSummary: z.array(z.string().min(1).max(500)).max(8),
  rawTextExcerpt: z.string().max(MAX_RESUME_TEXT_CHARS),
  sourceType: z.enum(["pdf", "docx", "paste"]),
  updatedAt: z.string(),
});

export type CandidateProfile = z.infer<typeof CandidateProfileSchema>;

export type ParseResumeErrorCode =
  | "FILE_TOO_LARGE"
  | "UNSUPPORTED_TYPE"
  | "UNREADABLE_RESUME"
  | "EMPTY_TEXT";

export type ParseResumeResult =
  | {
      ok: true;
      text: string;
      sourceType: "pdf" | "docx" | "paste";
    }
  | {
      ok: false;
      error: string;
      code: ParseResumeErrorCode;
    };

const PDF_MIME_TYPES = new Set(["application/pdf", "application/x-pdf"]);
const DOCX_MIME_TYPES = new Set([
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

/**
 * Strips ASCII control characters (preserving tabs and newlines),
 * normalizes line endings and excessive whitespace, and trims to max length.
 */
export function normalizeResumeText(raw: string): string {
  const withoutControlChars = raw.replace(
    /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g,
    " "
  );

  return withoutControlChars
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, MAX_RESUME_TEXT_CHARS);
}

export function detectResumeSourceType(
  mimeType?: string | null,
  fileName?: string | null
): "pdf" | "docx" | null {
  const normalizedMime = (mimeType || "").toLowerCase().trim();
  const normalizedName = (fileName || "").toLowerCase().trim();

  if (PDF_MIME_TYPES.has(normalizedMime) || normalizedName.endsWith(".pdf")) {
    return "pdf";
  }

  if (DOCX_MIME_TYPES.has(normalizedMime) || normalizedName.endsWith(".docx")) {
    return "docx";
  }

  return null;
}

export function parsePastedResumeText(rawText: string): ParseResumeResult {
  const cleaned = normalizeResumeText(rawText);
  if (cleaned.replace(/\s+/g, "").length < MIN_MEANINGFUL_TEXT_CHARS) {
    return {
      ok: false,
      code: "EMPTY_TEXT",
      error:
        "Please paste at least a short summary of your resume (50+ characters).",
    };
  }

  return {
    ok: true,
    text: cleaned,
    sourceType: "paste",
  };
}

export async function parseResumeBuffer(params: {
  buffer: Uint8Array | Buffer;
  mimeType?: string | null;
  fileName?: string | null;
}): Promise<ParseResumeResult> {
  const { buffer, mimeType, fileName } = params;

  if (buffer.byteLength > MAX_RESUME_BYTES) {
    return {
      ok: false,
      code: "FILE_TOO_LARGE",
      error: "Resume file exceeds the 2 MB limit. Please upload a smaller file or paste your text.",
    };
  }

  const sourceType = detectResumeSourceType(mimeType, fileName);
  if (!sourceType) {
    return {
      ok: false,
      code: "UNSUPPORTED_TYPE",
      error: "Unsupported file format. Please upload a PDF or DOCX file, or paste your resume text.",
    };
  }

  try {
    let extracted = "";

    if (sourceType === "pdf") {
      const uint8 =
        buffer instanceof Uint8Array
          ? new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength)
          : new Uint8Array(buffer);
      const result = await extractText(uint8, { mergePages: true });
      extracted = Array.isArray(result.text)
        ? result.text.join("\n")
        : result.text || "";
    } else {
      const nodeBuffer = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
      const result = await mammoth.extractRawText({ buffer: nodeBuffer });
      extracted = result.value || "";
    }

    const cleaned = normalizeResumeText(extracted);
    if (cleaned.replace(/\s+/g, "").length < MIN_MEANINGFUL_TEXT_CHARS) {
      return {
        ok: false,
        code: "UNREADABLE_RESUME",
        error:
          "We couldn't extract readable text from this file (it may be a scanned image PDF). Please paste your resume text instead.",
      };
    }

    return {
      ok: true,
      text: cleaned,
      sourceType,
    };
  } catch (error) {
    console.error("[parseResumeBuffer] Extraction failed:", error);
    return {
      ok: false,
      code: "UNREADABLE_RESUME",
      error:
        "We couldn't read this file. Please try another PDF/DOCX or paste your resume text instead.",
    };
  }
}

export async function parseResumeFile(file: File): Promise<ParseResumeResult> {
  if (file.size > MAX_RESUME_BYTES) {
    return {
      ok: false,
      code: "FILE_TOO_LARGE",
      error: "Resume file exceeds the 2 MB limit. Please upload a smaller file or paste your text.",
    };
  }

  const arrayBuffer = await file.arrayBuffer();
  return parseResumeBuffer({
    buffer: new Uint8Array(arrayBuffer),
    mimeType: file.type,
    fileName: file.name,
  });
}
