export interface FriendlyError {
  title: string;
  message: string;
  actionLabel?: string;
  recoverable: boolean;
  referenceCode?: string;
}

export type ErrorContext =
  | "auth"
  | "api"
  | "media"
  | "voice"
  | "upload"
  | "scoring"
  | "general";

function isFriendlyError(value: unknown): value is FriendlyError {
  return (
    typeof value === "object" &&
    value !== null &&
    "title" in value &&
    "message" in value &&
    "recoverable" in value &&
    typeof (value as FriendlyError).title === "string" &&
    typeof (value as FriendlyError).message === "string" &&
    typeof (value as FriendlyError).recoverable === "boolean"
  );
}

function extractFirebaseCode(input: unknown): string | null {
  if (typeof input === "string") {
    if (input.startsWith("auth/")) return input;
    const match = input.match(/\((auth\/[a-z0-9-]+)\)/i);
    return match ? match[1].toLowerCase() : null;
  }

  if (typeof input === "object" && input !== null) {
    const record = input as Record<string, unknown>;
    if (typeof record.code === "string" && record.code.startsWith("auth/")) {
      return record.code.toLowerCase();
    }
    if (typeof record.message === "string") {
      const match = record.message.match(/\((auth\/[a-z0-9-]+)\)/i);
      if (match) return match[1].toLowerCase();
    }
  }

  return null;
}

export function mapFirebaseAuthError(codeOrError: unknown): FriendlyError {
  const code = extractFirebaseCode(codeOrError);

  switch (code) {
    case "auth/invalid-credential":
    case "auth/user-not-found":
    case "auth/wrong-password":
    case "auth/invalid-login-credentials":
      return {
        title: "Sign In Failed",
        message:
          "Incorrect email or password. Please check your credentials and try again.",
        actionLabel: "Try Again",
        recoverable: true,
        referenceCode: "ERR_AUTH_INVALID",
      };

    case "auth/email-already-in-use":
    case "auth/email-already-exists":
      return {
        title: "Email Already Registered",
        message:
          "An account with this email already exists. Try signing in instead.",
        actionLabel: "Sign In",
        recoverable: true,
        referenceCode: "ERR_AUTH_EMAIL_IN_USE",
      };

    case "auth/weak-password":
      return {
        title: "Password Too Weak",
        message:
          "Please choose a stronger password with at least 6 characters.",
        recoverable: true,
        referenceCode: "ERR_AUTH_WEAK_PASSWORD",
      };

    case "auth/invalid-email":
      return {
        title: "Invalid Email Address",
        message: "Please enter a valid email address and try again.",
        recoverable: true,
        referenceCode: "ERR_AUTH_INVALID_EMAIL",
      };

    case "auth/too-many-requests":
      return {
        title: "Too Many Attempts",
        message:
          "Too many sign-in attempts in a short time. Please wait a minute and try again.",
        actionLabel: "Try Again",
        recoverable: true,
        referenceCode: "ERR_AUTH_RATE_LIMIT",
      };

    case "auth/network-request-failed":
      return {
        title: "Connection Issue",
        message:
          "Unable to reach the sign-in service. Check your internet connection and try again.",
        actionLabel: "Try Again",
        recoverable: true,
        referenceCode: "ERR_NETWORK",
      };

    case "auth/user-disabled":
      return {
        title: "Account Unavailable",
        message:
          "This account has been disabled. Please contact support for assistance.",
        recoverable: false,
        referenceCode: "ERR_AUTH_DISABLED",
      };

    default:
      return {
        title: "Authentication Error",
        message:
          "We couldn't complete your request right now. Please try again in a moment.",
        actionLabel: "Try Again",
        recoverable: true,
        referenceCode: "ERR_AUTH_UNKNOWN",
      };
  }
}

function mapHttpStatus(status: number, context: ErrorContext): FriendlyError {
  switch (status) {
    case 401:
      return {
        title: "Session Expired",
        message: "Your session has expired. Please sign in again to continue.",
        actionLabel: "Sign In Again",
        recoverable: true,
        referenceCode: "ERR_UNAUTHORIZED",
      };

    case 403:
      return {
        title: "Access Denied",
        message: "You don't have permission to access this resource.",
        recoverable: false,
        referenceCode: "ERR_FORBIDDEN",
      };

    case 404:
      return {
        title: "Not Found",
        message:
          "We couldn't find what you were looking for. It may have been moved or removed.",
        recoverable: false,
        referenceCode: "ERR_NOT_FOUND",
      };

    case 413:
      return {
        title: "File Too Large",
        message: "Please upload a file smaller than 2 MB and try again.",
        actionLabel: "Choose Another File",
        recoverable: true,
        referenceCode: "ERR_PAYLOAD_TOO_LARGE",
      };

    case 422:
      return {
        title:
          context === "upload" ? "Unreadable File" : "Invalid Input",
        message:
          context === "upload"
            ? "We couldn't extract text from that file. Try pasting your text directly instead."
            : "Some of the details provided couldn't be processed. Please review and try again.",
        actionLabel:
          context === "upload" ? "Paste Text Instead" : "Review & Retry",
        recoverable: true,
        referenceCode: "ERR_UNPROCESSABLE",
      };

    case 429:
      return {
        title: "High AI Demand",
        message:
          "Our AI service is experiencing high traffic. Please wait about 30 seconds and try again.",
        actionLabel: "Try Again",
        recoverable: true,
        referenceCode: "ERR_RATE_LIMIT",
      };

    case 500:
    case 502:
    case 503:
    case 504:
      return {
        title: "Temporary Service Hiccup",
        message:
          context === "voice"
            ? "All voice interview slots are temporarily busy. Please try again in a moment."
            : "Something went wrong on our end. Please try again in a moment.",
        actionLabel: "Try Again",
        recoverable: true,
        referenceCode: "ERR_SERVICE_UNAVAILABLE",
      };

    default:
      return {
        title: "Request Failed",
        message:
          "We couldn't complete that request. Please try again in a moment.",
        actionLabel: "Try Again",
        recoverable: true,
        referenceCode: `ERR_HTTP_${status}`,
      };
  }
}

function mapMediaError(errorName: string): FriendlyError | null {
  switch (errorName) {
    case "NotAllowedError":
    case "PermissionDeniedError":
      return {
        title: "Microphone Access Needed",
        message:
          "Please allow microphone access in your browser's address bar settings, then try again.",
        actionLabel: "Check Mic Settings",
        recoverable: true,
        referenceCode: "ERR_MIC_PERMISSION",
      };

    case "NotFoundError":
    case "DevicesNotFoundError":
      return {
        title: "No Microphone Detected",
        message:
          "We couldn't find an active microphone. Connect a microphone and try again.",
        actionLabel: "Try Again",
        recoverable: true,
        referenceCode: "ERR_MIC_NOT_FOUND",
      };

    case "NotReadableError":
    case "TrackStartError":
      return {
        title: "Microphone Unavailable",
        message:
          "Your microphone may be in use by another application. Close other apps using it and try again.",
        actionLabel: "Try Again",
        recoverable: true,
        referenceCode: "ERR_MIC_BUSY",
      };

    default:
      return null;
  }
}

export function toFriendlyError(
  errOrStatus: unknown,
  context: ErrorContext = "general"
): FriendlyError {
  if (isFriendlyError(errOrStatus)) {
    return errOrStatus;
  }

  // Numeric HTTP status
  if (typeof errOrStatus === "number" && errOrStatus >= 400) {
    return mapHttpStatus(errOrStatus, context);
  }

  // Object with numeric HTTP status
  if (
    typeof errOrStatus === "object" &&
    errOrStatus !== null &&
    "status" in errOrStatus &&
    typeof (errOrStatus as { status?: unknown }).status === "number"
  ) {
    const status = (errOrStatus as { status: number }).status;
    if (status >= 400) {
      return mapHttpStatus(status, context);
    }
  }

  // Firebase Auth errors
  const firebaseCode = extractFirebaseCode(errOrStatus);
  if (firebaseCode) {
    return mapFirebaseAuthError(firebaseCode);
  }

  // Browser MediaDevices / DOMException errors
  if (typeof errOrStatus === "object" && errOrStatus !== null) {
    const errObj = errOrStatus as { name?: unknown; message?: unknown };
    const name = typeof errObj.name === "string" ? errObj.name : "";
    const message = typeof errObj.message === "string" ? errObj.message : "";

    const mediaError = mapMediaError(name);
    if (mediaError) return mediaError;

    if (name === "AbortError") {
      return {
        title: "Request Timed Out",
        message: "The request took too long to respond. Please try again.",
        actionLabel: "Try Again",
        recoverable: true,
        referenceCode: "ERR_TIMEOUT",
      };
    }

    if (
      /failed to fetch|networkerror|load failed|network request failed/i.test(
        message
      )
    ) {
      return {
        title: "Connection Lost",
        message:
          "Unable to reach the server. Please check your internet connection and try again.",
        actionLabel: "Try Again",
        recoverable: true,
        referenceCode: "ERR_NETWORK",
      };
    }

    if (
      context === "voice" ||
      /livekit|voice room|room connection|capacity|ice failed/i.test(message)
    ) {
      return {
        title: "Voice Connection Interrupted",
        message:
          "We couldn't connect to the voice interview room right now. Please try again shortly.",
        actionLabel: "Try Again",
        recoverable: true,
        referenceCode: "ERR_VOICE_CONNECT",
      };
    }
  }

  if (context === "auth") {
    return mapFirebaseAuthError(errOrStatus);
  }

  if (context === "scoring") {
    return {
      title: "Scoring Unavailable",
      message:
        "We couldn't finish scoring your interview right now. Your transcript is safely saved — try retrying below.",
      actionLabel: "Retry Scoring",
      recoverable: true,
      referenceCode: "ERR_SCORING_FAILED",
    };
  }

  return {
    title: "Something Went Wrong",
    message: "An unexpected error occurred. Please try again.",
    actionLabel: "Try Again",
    recoverable: true,
    referenceCode: "ERR_UNKNOWN",
  };
}
