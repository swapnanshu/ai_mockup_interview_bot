export const PWA_INSTALL_DISMISSED_KEY = "pwa_install_banner_dismissed_at";
export const PWA_CHUNK_RELOAD_KEY = "pwa_last_chunk_reload_at";
export const PWA_SW_RELOAD_KEY = "pwa_last_sw_reload_at";

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const NON_SAFARI_IOS_RE =
  /CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|YaBrowser|GSA|FBAN|FBAV|Instagram|Line\//i;

const CHUNK_LOAD_PATTERNS = [
  /ChunkLoadError/i,
  /Loading\s+(?:CSS\s+)?chunk\s+[\w-]+\s+failed/i,
  /Failed to fetch dynamically imported module/i,
  /Importing a module script failed/i,
  /error loading dynamically imported module/i,
];

/**
 * Returns true when running inside an installed PWA window (standalone mode on
 * Chromium/Android/Desktop or Apple Web App mode on iOS Safari).
 */
export function isStandaloneDisplayMode(): boolean {
  if (typeof window === "undefined") return false;

  const nav = window.navigator as Navigator & { standalone?: boolean };
  if (nav.standalone === true) {
    return true;
  }

  try {
    return window.matchMedia("(display-mode: standalone)").matches;
  } catch {
    return false;
  }
}

/**
 * Detects iOS / iPadOS Safari (including iPadOS desktop-mode Safari where the
 * UA reports Macintosh alongside multi-touch support), while excluding Chrome,
 * Firefox, Edge, and other third-party browsers on iOS.
 */
export function isIosSafari(userAgent: string, maxTouchPoints = 0): boolean {
  if (!userAgent) return false;

  const isIosDevice =
    /iP(?:hone|ad|od)/i.test(userAgent) ||
    (/Macintosh/i.test(userAgent) && maxTouchPoints > 1);

  if (!isIosDevice) return false;
  if (NON_SAFARI_IOS_RE.test(userAgent)) return false;

  return /AppleWebKit/i.test(userAgent) && /Safari/i.test(userAgent);
}

/**
 * Returns true when the floating install banner is allowed to appear based on
 * the persisted dismissal timestamp and cooldown window (default 7 days).
 */
export function shouldShowInstallBanner(
  nowMs: number,
  dismissedAtMs: number | null | undefined,
  cooldownDays = 7
): boolean {
  if (dismissedAtMs == null || !Number.isFinite(dismissedAtMs)) {
    return true;
  }
  const cooldownMs = Math.max(0, cooldownDays) * MS_PER_DAY;
  return nowMs - dismissedAtMs >= cooldownMs;
}

/**
 * Identifies Next.js / Webpack / ESM dynamic import chunk-loading failures that
 * occur when an idle tab references assets from an older deployment.
 */
export function isChunkLoadError(errorOrMessage: unknown): boolean {
  if (!errorOrMessage) return false;

  const candidates: string[] = [];
  if (typeof errorOrMessage === "string") {
    candidates.push(errorOrMessage);
  } else if (typeof errorOrMessage === "object") {
    const err = errorOrMessage as {
      name?: unknown;
      message?: unknown;
      reason?: unknown;
    };
    if (typeof err.name === "string") candidates.push(err.name);
    if (typeof err.message === "string") candidates.push(err.message);
    if (typeof err.reason === "string") candidates.push(err.reason);
    if (err.reason && typeof err.reason === "object") {
      const reasonObj = err.reason as { name?: unknown; message?: unknown };
      if (typeof reasonObj.name === "string") candidates.push(reasonObj.name);
      if (typeof reasonObj.message === "string") {
        candidates.push(reasonObj.message);
      }
    }
  }

  return candidates.some((text) =>
    CHUNK_LOAD_PATTERNS.some((pattern) => pattern.test(text))
  );
}

/**
 * Throttles automatic ChunkLoadError reloads (default max 1 reload per 60s)
 * so a persistent failure can never trigger an infinite reload loop.
 */
export function canAttemptChunkReload(
  nowMs: number,
  lastReloadMs: number | null | undefined,
  windowMs = 60_000
): boolean {
  if (lastReloadMs == null || !Number.isFinite(lastReloadMs)) {
    return true;
  }
  return nowMs - lastReloadMs >= Math.max(0, windowMs);
}

/**
 * Routes where the proactive floating install notification should stay hidden
 * (active voice interview room, maintenance screen, offline fallback).
 */
export function isInstallBannerSuppressedPath(
  pathname: string | null | undefined
): boolean {
  if (!pathname) return false;
  if (pathname === "/offline" || pathname === "/maintenance") {
    return true;
  }
  // Active voice interview room: /interview/[id] (but not /interview setup or /interview/[id]/feedback)
  return /^\/interview\/[^/]+\/?$/.test(pathname);
}
