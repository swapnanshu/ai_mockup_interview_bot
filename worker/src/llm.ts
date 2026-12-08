import { llm } from "@livekit/agents";
import * as google from "@livekit/agents-plugin-google";
import * as openai from "@livekit/agents-plugin-openai";

export const PRIMARY_LIVE_LLM_MODEL = "gemini-3.5-flash-lite";
export const FALLBACK_GROQ_MODEL = "openai/gpt-oss-20b";
export const GROQ_BASE_URL = "https://api.groq.com/openai/v1";

export interface PrimaryGeminiLLMOptions {
  model?: string;
  apiKey?: string;
  temperature?: number;
}

export interface GroqFallbackLLMOptions {
  model?: string;
  apiKey?: string;
  baseURL?: string;
  temperature?: number;
}

export interface LiveVoiceLLMOptions {
  temperature?: number;
  primaryLLM?: llm.LLM;
  fallbackLLM?: llm.LLM;
  groqApiKey?: string;
  attemptTimeout?: number;
  maxRetryPerLLM?: number;
}

/**
 * Primary live voice LLM: zero-thinking Gemini Flash for low-latency voice turns (ADR 0008).
 */
export function createPrimaryGeminiLLM(
  opts: PrimaryGeminiLLMOptions = {},
): google.LLM {
  const model =
    opts.model ?? process.env.LIVE_LLM_MODEL ?? PRIMARY_LIVE_LLM_MODEL;

  return new google.LLM({
    model,
    apiKey:
      opts.apiKey ??
      process.env.GOOGLE_API_KEY ??
      process.env.GOOGLE_GENERATIVE_AI_API_KEY,
    temperature: opts.temperature ?? 0.6,
    ...(model.startsWith("gemini-2.5")
      ? { thinkingConfig: { thinkingBudget: 0 } }
      : {}),
  });
}

/**
 * Fallback live voice LLM: OpenAI-compatible Groq model for 429/outage failover (ADR 0008).
 */
export function createGroqFallbackLLM(
  opts: GroqFallbackLLMOptions = {},
): openai.LLM {
  return openai.LLM.withGroq({
    model:
      opts.model ?? process.env.FALLBACK_GROQ_MODEL ?? FALLBACK_GROQ_MODEL,
    baseURL: opts.baseURL ?? GROQ_BASE_URL,
    apiKey: opts.apiKey ?? process.env.GROQ_API_KEY,
    temperature: opts.temperature ?? 0.6,
  });
}

/**
 * Builds the live voice LLM wrapped in LiveKit's FallbackAdapter when Groq is configured.
 * Falls back automatically to Groq Llama 3.3 70B on Gemini HTTP 429 or transient failures.
 */
export function createLiveVoiceLLM(opts: LiveVoiceLLMOptions = {}): llm.LLM {
  const temperature = opts.temperature ?? 0.6;
  const primary = opts.primaryLLM ?? createPrimaryGeminiLLM({ temperature });

  const resolvedGroqKey = opts.groqApiKey ?? process.env.GROQ_API_KEY;
  const fallback =
    opts.fallbackLLM ??
    (resolvedGroqKey
      ? createGroqFallbackLLM({ apiKey: resolvedGroqKey, temperature })
      : null);

  if (!fallback) {
    console.warn(
      "[llm] GROQ_API_KEY is not set; running with primary Gemini LLM without Groq fallback.",
    );
    return primary;
  }

  // LiveKit FallbackAdapter does not attach an 'error' listener to child LLMs,
  // so an unhandled 'error' event on primary would crash Node before failover completes.
  primary.on("error", (ev) => {
    console.warn(
      "[llm] Primary Gemini LLM error (FallbackAdapter failing over to Groq):",
      ev.error instanceof Error ? ev.error.message : ev.error,
    );
  });

  const adapter = new llm.FallbackAdapter({
    llms: [primary, fallback],
    // Gemini 3.5+ rejects RPC deadlines below 10s (INVALID_ARGUMENT)
    attemptTimeout: opts.attemptTimeout ?? 15.0,
    maxRetryPerLLM: opts.maxRetryPerLLM ?? 0,
  });

  return adapter;
}
