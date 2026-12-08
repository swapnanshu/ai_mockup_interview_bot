import { describe, expect, it } from "vitest";
import {
  mapFirebaseAuthError,
  toFriendlyError,
} from "@/lib/errors/userFriendlyError";
import { getSafeRedirectPath } from "@/lib/auth/safeRedirect";

describe("mapFirebaseAuthError", () => {
  it("maps invalid credential errors to calm plain-English copy", () => {
    for (const code of [
      "auth/invalid-credential",
      "auth/user-not-found",
      "auth/wrong-password",
    ]) {
      const result = mapFirebaseAuthError(code);
      expect(result.title).toBe("Sign In Failed");
      expect(result.message).toMatch(/Incorrect email or password/i);
      expect(result.message).not.toContain("Firebase");
      expect(result.recoverable).toBe(true);
      expect(result.referenceCode).toBe("ERR_AUTH_INVALID");
    }
  });

  it("extracts code from FirebaseError objects and message strings", () => {
    const fromObject = mapFirebaseAuthError({
      code: "auth/email-already-in-use",
      message: "Firebase: Error (auth/email-already-in-use).",
    });
    expect(fromObject.referenceCode).toBe("ERR_AUTH_EMAIL_IN_USE");
    expect(fromObject.message).not.toContain("Firebase");

    const fromError = mapFirebaseAuthError(
      new Error("Firebase: Error (auth/too-many-requests).")
    );
    expect(fromError.referenceCode).toBe("ERR_AUTH_RATE_LIMIT");
    expect(fromError.message).not.toContain("Firebase");
  });

  it("maps weak password and network failures cleanly", () => {
    expect(mapFirebaseAuthError("auth/weak-password").referenceCode).toBe(
      "ERR_AUTH_WEAK_PASSWORD"
    );
    expect(
      mapFirebaseAuthError("auth/network-request-failed").referenceCode
    ).toBe("ERR_NETWORK");
  });

  it("never leaks raw unknown error strings", () => {
    const result = mapFirebaseAuthError(
      new Error("INTERNAL_SECRET_TOKEN_LEAK")
    );
    expect(result.message).not.toContain("INTERNAL_SECRET_TOKEN_LEAK");
    expect(result.referenceCode).toBe("ERR_AUTH_UNKNOWN");
  });
});

describe("toFriendlyError", () => {
  it("maps HTTP status codes to structured friendly errors", () => {
    expect(toFriendlyError(401).referenceCode).toBe("ERR_UNAUTHORIZED");
    expect(toFriendlyError(403).recoverable).toBe(false);
    expect(toFriendlyError(404).referenceCode).toBe("ERR_NOT_FOUND");
    expect(toFriendlyError(413).message).toMatch(/2 MB/i);
    expect(toFriendlyError(422, "upload").actionLabel).toMatch(/Paste/i);
    expect(toFriendlyError(429).referenceCode).toBe("ERR_RATE_LIMIT");
    expect(toFriendlyError(500).referenceCode).toBe("ERR_SERVICE_UNAVAILABLE");
    expect(toFriendlyError(503).referenceCode).toBe("ERR_SERVICE_UNAVAILABLE");
  });

  it("maps browser MediaDevices errors cleanly", () => {
    const denied = new Error("Permission denied");
    denied.name = "NotAllowedError";
    const deniedResult = toFriendlyError(denied, "media");
    expect(deniedResult.title).toBe("Microphone Access Needed");
    expect(deniedResult.referenceCode).toBe("ERR_MIC_PERMISSION");

    const missing = new Error("Requested device not found");
    missing.name = "NotFoundError";
    const missingResult = toFriendlyError(missing, "media");
    expect(missingResult.title).toBe("No Microphone Detected");
    expect(missingResult.referenceCode).toBe("ERR_MIC_NOT_FOUND");
  });

  it("maps network fetch and timeout errors without leaking internals", () => {
    const netErr = new TypeError("Failed to fetch");
    expect(toFriendlyError(netErr).referenceCode).toBe("ERR_NETWORK");

    const abortErr = new Error("The operation was aborted");
    abortErr.name = "AbortError";
    expect(toFriendlyError(abortErr).referenceCode).toBe("ERR_TIMEOUT");

    const secretErr = new Error("ECONNREFUSED 10.0.0.5:5432 password=abc");
    const generic = toFriendlyError(secretErr);
    expect(generic.message).not.toContain("ECONNREFUSED");
    expect(generic.message).not.toContain("password=abc");
  });

  it("maps voice connection errors calmly", () => {
    const voiceErr = toFriendlyError(
      new Error("LiveKit room connection timeout"),
      "voice"
    );
    expect(voiceErr.referenceCode).toBe("ERR_VOICE_CONNECT");
    expect(voiceErr.message).not.toContain("LiveKit");
  });
});

describe("getSafeRedirectPath", () => {
  it("allows valid same-origin relative paths with query and hash", () => {
    expect(getSafeRedirectPath("/")).toBe("/");
    expect(getSafeRedirectPath("/interview")).toBe("/interview");
    expect(getSafeRedirectPath("/interview/abc-123/feedback?attempt=2")).toBe(
      "/interview/abc-123/feedback?attempt=2"
    );
    expect(getSafeRedirectPath("/interview/abc#transcript")).toBe(
      "/interview/abc#transcript"
    );
  });

  it("blocks open-redirect vectors", () => {
    expect(getSafeRedirectPath("https://evil.com")).toBe("/");
    expect(getSafeRedirectPath("http://evil.com/interview")).toBe("/");
    expect(getSafeRedirectPath("//evil.com/phish")).toBe("/");
    expect(getSafeRedirectPath("///evil.com")).toBe("/");
    expect(getSafeRedirectPath("javascript:alert(1)")).toBe("/");
    expect(getSafeRedirectPath("data:text/html,<script>alert(1)</script>")).toBe(
      "/"
    );
    expect(getSafeRedirectPath("/\\evil.com")).toBe("/");
    expect(getSafeRedirectPath("\\evil.com")).toBe("/");
    expect(getSafeRedirectPath("/interview\r\nSet-Cookie: a=b")).toBe("/");
  });

  it("blocks auth page redirect loops", () => {
    expect(getSafeRedirectPath("/sign-in")).toBe("/");
    expect(getSafeRedirectPath("/sign-in?next=/")).toBe("/");
    expect(getSafeRedirectPath("/sign-up")).toBe("/");
    expect(getSafeRedirectPath("/SIGN-IN")).toBe("/");
  });

  it("falls back for null, undefined, or empty values", () => {
    expect(getSafeRedirectPath(null)).toBe("/");
    expect(getSafeRedirectPath(undefined)).toBe("/");
    expect(getSafeRedirectPath("")).toBe("/");
    expect(getSafeRedirectPath("   ")).toBe("/");
  });
});
