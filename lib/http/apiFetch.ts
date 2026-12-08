"use client";

import { toast } from "sonner";
import {
  type ErrorContext,
  type FriendlyError,
  toFriendlyError,
} from "@/lib/errors/userFriendlyError";

export class ApiFetchError extends Error {
  readonly status: number;
  readonly friendly: FriendlyError;

  constructor(status: number, friendly: FriendlyError) {
    super(friendly.message);
    this.name = "ApiFetchError";
    this.status = status;
    this.friendly = friendly;
  }
}

export interface ApiFetchOptions extends RequestInit {
  context?: ErrorContext;
  suppressUnauthorizedRedirect?: boolean;
}

export async function apiFetch<T = unknown>(
  input: RequestInfo | URL,
  options: ApiFetchOptions = {}
): Promise<T> {
  const {
    context = "api",
    suppressUnauthorizedRedirect = false,
    ...init
  } = options;

  let response: Response;
  try {
    response = await fetch(input, init);
  } catch (error) {
    throw new ApiFetchError(0, toFriendlyError(error, context));
  }

  if (response.status === 401) {
    const friendly = toFriendlyError(401, context);
    if (typeof window !== "undefined" && !suppressUnauthorizedRedirect) {
      toast.error(friendly.title, { description: friendly.message });
      const currentPath = `${window.location.pathname}${window.location.search}`;
      const signInUrl = `/sign-in?reason=session_expired&next=${encodeURIComponent(
        currentPath
      )}`;
      window.location.assign(signInUrl);
    }
    throw new ApiFetchError(401, friendly);
  }

  if (!response.ok) {
    throw new ApiFetchError(
      response.status,
      toFriendlyError(response.status, context)
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    try {
      return (await response.json()) as T;
    } catch {
      throw new ApiFetchError(
        response.status,
        toFriendlyError(500, context)
      );
    }
  }

  return (await response.text()) as T;
}
