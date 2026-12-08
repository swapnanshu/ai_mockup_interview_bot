import crypto from "node:crypto";
import type { NextRequest } from "next/server";

/**
 * Validates the `x-worker-secret` header against `process.env.WORKER_API_SECRET`
 * using constant-time comparison to prevent timing side-channel leaks (ADR 0007).
 */
export function verifyWorkerSecret(req: NextRequest | Request): boolean {
  const expected = process.env.WORKER_API_SECRET;
  const provided = req.headers.get("x-worker-secret");

  if (!expected || !provided) {
    return false;
  }

  const expectedBuf = Buffer.from(expected, "utf8");
  const providedBuf = Buffer.from(provided, "utf8");

  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}
