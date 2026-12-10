import { NextRequest, NextResponse } from "next/server";
import { getSafeRedirectPath } from "@/lib/auth/safeRedirect";

const PROTECTED_PREFIXES = ["/interview"];
const AUTH_PATHS = new Set(["/sign-in", "/sign-up"]);

function isProtectedPath(pathname: string): boolean {
  if (pathname === "/") return true;
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // 0. Always allow /offline to bypass maintenance and auth gates so the SW can precache it
  if (pathname === "/offline") {
    return NextResponse.next();
  }

  // 1. Maintenance Mode gate
  if (process.env.MAINTENANCE_MODE === "true") {
    if (pathname === "/api/health" || pathname === "/maintenance") {
      return NextResponse.next();
    }

    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        {
          error:
            "We are currently performing scheduled maintenance. Please try again shortly.",
          referenceCode: "ERR_MAINTENANCE",
        },
        { status: 503 }
      );
    }

    const maintenanceUrl = new URL("/maintenance", request.url);
    return NextResponse.rewrite(maintenanceUrl, { status: 503 });
  }

  const hasSession = Boolean(request.cookies.get("session")?.value);

  // 2. Protect authenticated routes when session cookie is absent
  if (isProtectedPath(pathname) && !hasSession) {
    const signInUrl = new URL("/sign-in", request.url);
    const nextTarget = `${pathname}${search}`;
    signInUrl.searchParams.set("next", nextTarget);
    return NextResponse.redirect(signInUrl, 307);
  }

  // 3. Redirect visitors with a session cookie away from auth pages
  if (AUTH_PATHS.has(pathname) && hasSession) {
    const reason = request.nextUrl.searchParams.get("reason");

    // If redirected here due to an expired/revoked session cookie, clear the stale
    // cookie and allow /sign-in to render without triggering a redirect loop.
    if (reason === "session_expired") {
      const response = NextResponse.next();
      response.cookies.delete("session");
      return response;
    }

    const safeTarget = getSafeRedirectPath(
      request.nextUrl.searchParams.get("next"),
      "/"
    );
    return NextResponse.redirect(new URL(safeTarget, request.url), 307);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest\\.webmanifest|sw\\.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|map|woff|woff2|ttf)$).*)",
  ],
};
