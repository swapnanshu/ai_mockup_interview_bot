export type DurationPreset = "quick_drill" | "full_mock";
export type InterviewType = "technical" | "behavioral" | "mixed";
export type SeniorityLevel = "entry" | "mid" | "senior";
export type EndReason =
  | "completed"
  | "hard_cutoff"
  | "idle_timeout"
  | "user_ended"
  | "disconnected";

export interface CompetencyModule {
  id: string;
  title: string;
  anchorQuestion: string;
  targetZones: string[];
  expectedSignals: string[];
  redFlags: string[];
  probeAngles: string[];
  targetDurationSec: number;
}

export interface InterviewPlan {
  version: 1;
  modules: CompetencyModule[];
  rubricCalibrationNotes: string;
}

export interface WorkerInterviewDoc {
  id: string;
  userId: string;
  role: string;
  level: SeniorityLevel;
  interviewType: InterviewType;
  durationPreset: DurationPreset;
  techstack: string[];
  plan?: InterviewPlan;
  questions?: string[];
}

export interface Turn {
  turnId: string;
  role: "user" | "assistant";
  content: string;
  timestampMs: number;
  moduleId: string;
}

export interface LoggedNudge {
  moduleId: string;
  turnId: string;
  reason: string;
}

export interface WorkerAttemptDoc {
  id: string;
  interviewId: string;
  userId: string;
  attemptNumber: number;
  status: "in_progress" | "scoring" | "ready" | "incomplete" | "failed";
  startedAt: string;
  transcript: Turn[];
  nudges: LoggedNudge[];
}

export interface AttemptContextResponse {
  attempt: WorkerAttemptDoc;
  interview: WorkerInterviewDoc;
  userName?: string;
}

export interface CheckpointPayload {
  transcript: Turn[];
  nudges: LoggedNudge[];
  durationSec: number;
  lastCheckpointAt?: string;
}

export interface CheckpointResponse {
  success: boolean;
  attemptId: string;
  lastCheckpointAt: string;
}

export interface SubmitFeedbackPayload {
  attemptId: string;
  interviewId: string;
  userId: string;
  transcript: Array<{ role: string; content: string } | Turn>;
  nudges?: LoggedNudge[];
  durationSec?: number;
  endReason?: EndReason;
}

export class WorkerApiError extends Error {
  readonly status: number;
  readonly body: string;

  constructor(message: string, status: number, body: string) {
    super(message);
    this.name = "WorkerApiError";
    this.status = status;
    this.body = body;
  }
}

export interface WorkerApiClientOptions {
  baseUrl?: string;
  workerSecret?: string;
  fetchImpl?: typeof fetch;
  maxRetries?: number;
  initialBackoffMs?: number;
}

function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 429 || (status >= 500 && status <= 599);
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class WorkerApiClient {
  private readonly baseUrl: string;
  private readonly workerSecret: string;
  private readonly fetchImpl: typeof fetch;
  private readonly maxRetries: number;
  private readonly initialBackoffMs: number;

  constructor(opts: WorkerApiClientOptions = {}) {
    this.baseUrl = (
      opts.baseUrl ??
      process.env.NEXTJS_BASE_URL ??
      "http://localhost:3000"
    ).replace(/\/+$/, "");
    this.workerSecret = opts.workerSecret ?? process.env.WORKER_API_SECRET ?? "";
    this.fetchImpl = opts.fetchImpl ?? fetch;
    this.maxRetries = opts.maxRetries ?? 2;
    this.initialBackoffMs = opts.initialBackoffMs ?? 250;
  }

  private async requestJson<T>(
    path: string,
    init: { method: "GET" | "PATCH" | "POST"; body?: unknown },
  ): Promise<T> {
    const url = `${this.baseUrl}${path}`;
    const headers: Record<string, string> = {
      "x-worker-secret": this.workerSecret,
    };

    if (init.body !== undefined) {
      headers["Content-Type"] = "application/json";
    }

    let lastError: unknown;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        const res = await this.fetchImpl(url, {
          method: init.method,
          headers,
          body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
        });

        if (res.ok) {
          return (await res.json()) as T;
        }

        const errorBody = await res.text().catch(() => "");
        const apiError = new WorkerApiError(
          `Worker API ${init.method} ${path} failed with status ${res.status}`,
          res.status,
          errorBody,
        );

        if (!isRetryableStatus(res.status) || attempt === this.maxRetries) {
          throw apiError;
        }

        lastError = apiError;
      } catch (err) {
        if (err instanceof WorkerApiError && !isRetryableStatus(err.status)) {
          throw err;
        }
        lastError = err;
        if (attempt === this.maxRetries) {
          throw err;
        }
      }

      const backoffMs = this.initialBackoffMs * Math.pow(2, attempt);
      await delay(backoffMs);
    }

    throw lastError;
  }

  async getAttemptContext(attemptId: string): Promise<AttemptContextResponse> {
    return this.requestJson<AttemptContextResponse>(
      `/api/internal/attempts/${encodeURIComponent(attemptId)}`,
      { method: "GET" },
    );
  }

  async saveCheckpoint(
    attemptId: string,
    payload: CheckpointPayload,
  ): Promise<CheckpointResponse> {
    return this.requestJson<CheckpointResponse>(
      `/api/internal/attempts/${encodeURIComponent(attemptId)}/checkpoint`,
      { method: "PATCH", body: payload },
    );
  }

  async submitFeedback(payload: SubmitFeedbackPayload): Promise<unknown> {
    return this.requestJson<unknown>("/api/interviews/feedback", {
      method: "POST",
      body: payload,
    });
  }
}
