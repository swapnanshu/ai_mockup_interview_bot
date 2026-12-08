const AUTH_LOOP_PATHS = new Set(["/sign-in", "/sign-up"]);

/**
 * Validates and normalizes a post-authentication redirect path.
 * Only permits same-origin relative paths starting with a single "/" and
 * blocks open-redirect schemes, protocol-relative URLs, backslashes,
 * control characters, and auth page redirect loops.
 */
export function getSafeRedirectPath(
  rawNext: string | null | undefined,
  fallback = "/"
): string {
  if (typeof rawNext !== "string") return fallback;

  const trimmed = rawNext.trim();
  if (!trimmed) return fallback;

  // Must start with a single forward slash (rejects http:, javascript:, //evil.com, etc.)
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return fallback;
  }

  // Reject backslashes (browsers can normalize /\evil.com to //evil.com) and control chars
  if (trimmed.includes("\\") || /[\u0000-\u001F\u007F]/.test(trimmed)) {
    return fallback;
  }

  try {
    const parsed = new URL(trimmed, "http://localhost");
    if (parsed.origin !== "http://localhost") {
      return fallback;
    }

    const normalizedPath = parsed.pathname.toLowerCase();
    for (const blocked of AUTH_LOOP_PATHS) {
      if (
        normalizedPath === blocked ||
        normalizedPath.startsWith(`${blocked}/`)
      ) {
        return fallback;
      }
    }

    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}
