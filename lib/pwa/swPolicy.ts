export const OFFLINE_URL = "/offline";

export const PRECACHE_CRITICAL_URLS = [OFFLINE_URL] as const;

export const PRECACHE_OPTIONAL_URLS = [
  "/logo.svg",
  "/manifest.webmanifest",
  "/icons/icon-192x192.png",
  "/icons/icon-512x512.png",
] as const;

export const PRECACHE_URLS = [
  ...PRECACHE_CRITICAL_URLS,
  ...PRECACHE_OPTIONAL_URLS,
] as const;

export type HeaderLookup =
  | Headers
  | Record<string, string | null | undefined>
  | undefined;

function getHeaderValue(headers: HeaderLookup, name: string): string | null {
  if (!headers) return null;

  if (typeof (headers as Headers).get === "function") {
    return (headers as Headers).get(name);
  }

  const target = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target) {
      return value ?? null;
    }
  }

  return null;
}

/**
 * Returns true if the request must bypass the Service Worker completely
 * (handled directly by the browser network stack).
 */
export function shouldBypassServiceWorker(
  url: string | URL,
  method: string,
  headers: HeaderLookup,
  origin: string
): boolean {
  if (method.toUpperCase() !== "GET") {
    return true;
  }

  let parsed: URL;
  try {
    parsed = url instanceof URL ? url : new URL(url, origin);
  } catch {
    return true;
  }

  // Strictly bypass cross-origin traffic (Firebase, LiveKit, Deepgram, Gemini, CDNs)
  if (parsed.origin !== origin) {
    return true;
  }

  const { pathname, searchParams } = parsed;

  // Never intercept API routes or the Service Worker script itself
  if (
    pathname === "/api" ||
    pathname.startsWith("/api/") ||
    pathname === "/sw.js"
  ) {
    return true;
  }

  // Bypass Next.js HMR and RSC flight payloads to prevent hydration/deploy mismatches
  if (
    pathname === "/_next/webpack-hmr" ||
    pathname.startsWith("/_next/webpack-hmr/") ||
    searchParams.has("_rsc") ||
    getHeaderValue(headers, "rsc") === "1"
  ) {
    return true;
  }

  return false;
}

/**
 * Matches Next.js content-hashed production build assets (`/_next/static/*`).
 */
export function isImmutableStaticAsset(pathname: string): boolean {
  return pathname.startsWith("/_next/static/");
}

/**
 * Matches local static public assets (`/icons/*`, `/pattern.png`, `/*.svg`, local images)
 * eligible for Stale-While-Revalidate caching.
 */
export function isLocalPublicAsset(pathname: string): boolean {
  if (pathname.startsWith("/icons/")) {
    return true;
  }

  if (pathname.startsWith("/_next/") || pathname.startsWith("/api/")) {
    return false;
  }

  return /\.(?:svg|png|webp|ico)$/i.test(pathname);
}
