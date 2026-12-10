import { buildServiceWorkerScript } from "@/lib/pwa/serviceWorkerTemplate";

export const dynamic = "force-dynamic";

function resolveServiceWorkerVersion(): string {
  return (
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.NEXT_PUBLIC_APP_VERSION ||
    (process.env.NODE_ENV === "development" ? "dev" : "v1")
  );
}

export function GET() {
  const version = resolveServiceWorkerVersion();
  const script = buildServiceWorkerScript(version);

  return new Response(script, {
    status: 200,
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "no-cache, no-store, must-revalidate",
      "Service-Worker-Allowed": "/",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
