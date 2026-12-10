import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";
import { GET as getServiceWorkerRoute } from "@/app/sw.js/route";
import { BRAND } from "@/constants/brand";
import {
  buildBrandLogoSvg,
  type LogoSurface,
  type LogoVariant,
} from "@/lib/brand/logoSvg";
import {
  canAttemptChunkReload,
  isChunkLoadError,
  isInstallBannerSuppressedPath,
  isIosSafari,
  shouldShowInstallBanner,
} from "@/lib/pwa/platform";
import {
  buildServiceWorkerScript,
  getSwCacheNames,
  sanitizeSwVersion,
} from "@/lib/pwa/serviceWorkerTemplate";
import {
  isImmutableStaticAsset,
  isLocalPublicAsset,
  shouldBypassServiceWorker,
} from "@/lib/pwa/swPolicy";

const ORIGIN = "https://prep.example.com";
const ALL_VARIANTS: LogoVariant[] = ["breakthrough", "carved-gem"];
const ALL_SURFACES: LogoSurface[] = [
  "tile",
  "maskable",
  "transparent",
  "print",
  "favicon",
];

describe("buildBrandLogoSvg", () => {
  it("produces valid <svg> under 3 KB with zero embedded bitmaps for both variants across all 5 surfaces", () => {
    for (const variant of ALL_VARIANTS) {
      for (const surface of ALL_SURFACES) {
        const svg = buildBrandLogoSvg(variant, surface);
        const bytes = Buffer.byteLength(svg, "utf8");

        expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(
          true
        );
        expect(svg.trim().endsWith("</svg>")).toBe(true);
        expect(bytes).toBeLessThan(3072);
        expect(svg).not.toContain("data:image");
        expect(svg).not.toContain("<image");
      }
    }
  });

  it("uses monochrome #0F172A ink on the print surface for both variants", () => {
    for (const variant of ALL_VARIANTS) {
      const svg = buildBrandLogoSvg(variant, "print");
      expect(svg).toContain('viewBox="88 86 338 338"');
      expect(svg).toContain("#0F172A");
      expect(svg).not.toContain("#CAC5FE");
      expect(svg).not.toContain("#38BDF8");
      expect(svg).not.toContain("#08090D");
    }
  });

  it("applies scale(0.84) safe-zone framing on the maskable surface for both variants", () => {
    for (const variant of ALL_VARIANTS) {
      const svg = buildBrandLogoSvg(variant, "maskable");
      expect(svg).toContain('viewBox="0 0 512 512"');
      expect(svg).toContain('fill="#08090D"');
      expect(svg).toContain(
        'transform="translate(256 256) scale(0.84) translate(-256 -256)"'
      );
    }
  });

  it("applies heavier optical-cut strokes on favicon and uses an SVG mask on carved-gem", () => {
    const breakthroughFavicon = buildBrandLogoSvg("breakthrough", "favicon");
    const breakthroughTile = buildBrandLogoSvg("breakthrough", "tile");
    expect(breakthroughFavicon).toContain('stroke-width="32"');
    expect(breakthroughFavicon).toContain('stroke-width="38"');
    expect(breakthroughTile).toContain('stroke-width="22"');
    expect(breakthroughTile).toContain('stroke-width="28"');

    const carvedFavicon = buildBrandLogoSvg("carved-gem", "favicon");
    const carvedTile = buildBrandLogoSvg("carved-gem", "tile");
    expect(carvedTile).toContain("<mask ");
    expect(carvedTile).toContain('stroke-width="38"');
    expect(carvedFavicon).toContain('stroke-width="46"');
  });
});

describe("manifest()", () => {
  it("returns valid required PWA fields, standalone display, any + maskable icons, and shortcuts", () => {
    const result = manifest();

    expect(result.id).toBe("/");
    expect(result.name).toBe(BRAND.name);
    expect(result.short_name).toBe(BRAND.shortName);
    expect(result.description).toBe(BRAND.description);
    expect(result.start_url).toBe("/?source=pwa");
    expect(result.scope).toBe("/");
    expect(result.display).toBe("standalone");
    expect(result.background_color).toBe("#08090D");
    expect(result.theme_color).toBe("#08090D");

    const icons = result.icons ?? [];
    expect(icons).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          src: "/icons/icon-192x192.png",
          sizes: "192x192",
          type: "image/png",
          purpose: "any",
        }),
        expect.objectContaining({
          src: "/icons/icon-512x512.png",
          sizes: "512x512",
          type: "image/png",
          purpose: "any",
        }),
        expect.objectContaining({
          src: "/icons/icon-maskable-192x192.png",
          sizes: "192x192",
          type: "image/png",
          purpose: "maskable",
        }),
        expect.objectContaining({
          src: "/icons/icon-maskable-512x512.png",
          sizes: "512x512",
          type: "image/png",
          purpose: "maskable",
        }),
      ])
    );

    const shortcuts = result.shortcuts ?? [];
    expect(shortcuts.length).toBeGreaterThanOrEqual(2);
    expect(shortcuts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "New Interview", url: "/interview" }),
        expect.objectContaining({ name: "Dashboard", url: "/" }),
      ])
    );
  });
});

describe("swPolicy", () => {
  it("bypasses non-GET requests, /api/*, /sw.js, cross-origin URLs, RSC payloads, and webpack HMR", () => {
    // Non-GET methods
    expect(shouldBypassServiceWorker("/", "POST", undefined, ORIGIN)).toBe(
      true
    );
    expect(shouldBypassServiceWorker("/", "PATCH", undefined, ORIGIN)).toBe(
      true
    );
    expect(shouldBypassServiceWorker("/", "DELETE", undefined, ORIGIN)).toBe(
      true
    );

    // API & SW endpoints
    expect(
      shouldBypassServiceWorker("/api/health", "GET", undefined, ORIGIN)
    ).toBe(true);
    expect(
      shouldBypassServiceWorker("/api/livekit/token", "GET", undefined, ORIGIN)
    ).toBe(true);
    expect(shouldBypassServiceWorker("/api", "GET", undefined, ORIGIN)).toBe(
      true
    );
    expect(shouldBypassServiceWorker("/sw.js", "GET", undefined, ORIGIN)).toBe(
      true
    );

    // Cross-origin URLs
    expect(
      shouldBypassServiceWorker(
        "https://identitytoolkit.googleapis.com/v1/accounts",
        "GET",
        undefined,
        ORIGIN
      )
    ).toBe(true);
    expect(
      shouldBypassServiceWorker(
        "https://livekit.cloud/rtc",
        "GET",
        undefined,
        ORIGIN
      )
    ).toBe(true);

    // Next.js RSC flight payloads & HMR
    expect(
      shouldBypassServiceWorker("/interview?_rsc=1a2b3", "GET", undefined, ORIGIN)
    ).toBe(true);
    expect(
      shouldBypassServiceWorker("/interview", "GET", { RSC: "1" }, ORIGIN)
    ).toBe(true);
    expect(
      shouldBypassServiceWorker(
        "/interview",
        "GET",
        new Headers({ rsc: "1" }),
        ORIGIN
      )
    ).toBe(true);
    expect(
      shouldBypassServiceWorker("/_next/webpack-hmr", "GET", undefined, ORIGIN)
    ).toBe(true);
  });

  it("allows same-origin GET navigations and static assets through SW routing", () => {
    expect(shouldBypassServiceWorker("/", "GET", undefined, ORIGIN)).toBe(
      false
    );
    expect(shouldBypassServiceWorker("/offline", "GET", undefined, ORIGIN)).toBe(
      false
    );
    expect(
      shouldBypassServiceWorker(
        "/_next/static/chunks/app/page-1234.js",
        "GET",
        undefined,
        ORIGIN
      )
    ).toBe(false);
    expect(
      shouldBypassServiceWorker(
        "/icons/icon-192x192.png",
        "GET",
        undefined,
        ORIGIN
      )
    ).toBe(false);
  });

  it("classifies immutable static bundles and local public assets accurately", () => {
    expect(isImmutableStaticAsset("/_next/static/chunks/main.js")).toBe(true);
    expect(isImmutableStaticAsset("/icons/icon-192x192.png")).toBe(false);
    expect(isImmutableStaticAsset("/api/health")).toBe(false);

    expect(isLocalPublicAsset("/icons/icon-192x192.png")).toBe(true);
    expect(isLocalPublicAsset("/logo.svg")).toBe(true);
    expect(isLocalPublicAsset("/pattern.png")).toBe(true);
    expect(isLocalPublicAsset("/favicon.ico")).toBe(true);
    expect(isLocalPublicAsset("/_next/static/media/logo.png")).toBe(false);
    expect(isLocalPublicAsset("/api/avatar.png")).toBe(false);
    expect(isLocalPublicAsset("/offline")).toBe(false);
  });
});

describe("buildServiceWorkerScript & /sw.js route", () => {
  it("sanitizes versions, embeds versioned cache names, and produces byte-different output per version", () => {
    expect(sanitizeSwVersion("  ")).toBe("dev");
    expect(sanitizeSwVersion("commit/abc@123")).toBe("commit-abc-123");

    const cachesA = getSwCacheNames("sha-111111");
    expect(cachesA.shellCache).toBe("prep-shell-sha-111111");
    expect(cachesA.assetsCache).toBe("prep-assets-sha-111111");

    const scriptA = buildServiceWorkerScript("sha-111111");
    const scriptB = buildServiceWorkerScript("sha-222222");

    expect(scriptA).not.toBe(scriptB);
    expect(scriptA).toContain('const CACHE_VERSION = "sha-111111";');
    expect(scriptA).toContain('const SHELL_CACHE = "prep-shell-sha-111111";');
    expect(scriptA).toContain('const ASSETS_CACHE = "prep-assets-sha-111111";');
    expect(scriptB).toContain('const CACHE_VERSION = "sha-222222";');

    // Syntactically valid JS
    expect(() => new Function(scriptA)).not.toThrow();
    expect(() => new Function(scriptB)).not.toThrow();
  });

  it("implements Network-First navigation fallback to /offline and production-only /_next/static/* caching", () => {
    const script = buildServiceWorkerScript("prod-v42");

    expect(script).toContain('if (request.mode === "navigate")');
    expect(script).toContain("shellCache.match(OFFLINE_URL)");
    expect(script).toContain('const IS_DEV = CACHE_VERSION === "dev";');
    expect(script).toContain("if (isImmutableStaticAsset(url.pathname))");
    expect(script).toContain("if (IS_DEV) {\n      return;\n    }");
    expect(script).toContain('data.type === "SKIP_WAITING"');
    expect(script).toContain('data.type === "CLEAR_RUNTIME_CACHES"');
  });

  it("serves /sw.js with strict no-cache and Service-Worker-Allowed headers", async () => {
    const response = getServiceWorkerRoute();

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe(
      "application/javascript; charset=utf-8"
    );
    expect(response.headers.get("Cache-Control")).toBe(
      "no-cache, no-store, must-revalidate"
    );
    expect(response.headers.get("Service-Worker-Allowed")).toBe("/");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");

    const body = await response.text();
    expect(body).toContain("CACHE_VERSION");
  });
});

describe("platform.ts", () => {
  it("distinguishes iOS Safari from iOS Chrome/Firefox/Edge, Android, and Desktop browsers", () => {
    const iphoneSafari =
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
    const ipadDesktopSafari =
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15";
    const iphoneChrome =
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/125.0.6422.80 Mobile/15E148 Safari/604.1";
    const iphoneFirefox =
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/126.0 Mobile/15E148 Safari/605.1.15";
    const iphoneEdge =
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 EdgiOS/125.0.2535.67 Mobile/15E148 Safari/605.1.15";
    const androidChrome =
      "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.6422.113 Mobile Safari/537.36";
    const desktopChrome =
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";

    expect(isIosSafari(iphoneSafari, 5)).toBe(true);
    expect(isIosSafari(ipadDesktopSafari, 5)).toBe(true);
    expect(isIosSafari(ipadDesktopSafari, 0)).toBe(false);
    expect(isIosSafari(iphoneChrome, 5)).toBe(false);
    expect(isIosSafari(iphoneFirefox, 5)).toBe(false);
    expect(isIosSafari(iphoneEdge, 5)).toBe(false);
    expect(isIosSafari(androidChrome, 5)).toBe(false);
    expect(isIosSafari(desktopChrome, 0)).toBe(false);
    expect(isIosSafari("", 0)).toBe(false);
  });

  it("enforces the 7-day install banner cooldown", () => {
    const dayMs = 24 * 60 * 60 * 1000;
    const now = 1_700_000_000_000;

    expect(shouldShowInstallBanner(now, null)).toBe(true);
    expect(shouldShowInstallBanner(now, undefined)).toBe(true);
    expect(shouldShowInstallBanner(now, Number.NaN)).toBe(true);

    expect(shouldShowInstallBanner(now, now - 1000)).toBe(false);
    expect(shouldShowInstallBanner(now, now - (7 * dayMs - 1))).toBe(false);
    expect(shouldShowInstallBanner(now, now - 7 * dayMs)).toBe(true);
    expect(shouldShowInstallBanner(now, now - 10 * dayMs)).toBe(true);
  });

  it("detects ChunkLoadError variants and throttles reloads to prevent infinite loops", () => {
    expect(isChunkLoadError("ChunkLoadError: Loading chunk 42 failed.")).toBe(
      true
    );
    expect(
      isChunkLoadError(new Error("Failed to fetch dynamically imported module"))
    ).toBe(true);
    expect(
      isChunkLoadError({
        reason: new Error("Loading CSS chunk app-layout failed"),
      })
    ).toBe(true);
    expect(isChunkLoadError({ name: "ChunkLoadError", message: "" })).toBe(
      true
    );
    expect(isChunkLoadError(new TypeError("Cannot read properties of null"))).toBe(
      false
    );
    expect(isChunkLoadError(null)).toBe(false);

    const now = 1_700_000_000_000;
    expect(canAttemptChunkReload(now, null)).toBe(true);
    expect(canAttemptChunkReload(now, undefined)).toBe(true);
    expect(canAttemptChunkReload(now, now - 5_000)).toBe(false);
    expect(canAttemptChunkReload(now, now - 59_999)).toBe(false);
    expect(canAttemptChunkReload(now, now - 60_000)).toBe(true);
  });

  it("suppresses the proactive install banner on active voice interview, offline, and maintenance routes", () => {
    expect(isInstallBannerSuppressedPath("/interview/abc123")).toBe(true);
    expect(isInstallBannerSuppressedPath("/interview/abc123/")).toBe(true);
    expect(isInstallBannerSuppressedPath("/offline")).toBe(true);
    expect(isInstallBannerSuppressedPath("/maintenance")).toBe(true);

    expect(isInstallBannerSuppressedPath("/")).toBe(false);
    expect(isInstallBannerSuppressedPath("/interview")).toBe(false);
    expect(isInstallBannerSuppressedPath("/interview/abc123/feedback")).toBe(
      false
    );
    expect(isInstallBannerSuppressedPath(null)).toBe(false);
  });
});
