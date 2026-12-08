import {
  type JobContext,
  type JobProcess,
  ServerOptions,
  cli,
  defineAgent,
  voice,
} from "@livekit/agents";
import * as silero from "@livekit/agents-plugin-silero";
import * as deepgram from "@livekit/agents-plugin-deepgram";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { WorkerApiClient } from "./apiClient.js";
import { InterviewAgent } from "./interviewAgent.js";
import { createLiveVoiceLLM } from "./llm.js";
import type { InterviewJobMetadata } from "./types.js";

dotenv.config({ path: ".env.local" });

// ─────────────────────────────────────────────────────────────────────
// Shared TTS factory — Deepgram Aura-2 (Net ₹0 via Deepgram $200 credit, ADR 0006)
// ─────────────────────────────────────────────────────────────────────
function createDeepgramTTS(): deepgram.TTS {
  return new deepgram.TTS({
    model: "aura-2-asteria-en",
  });
}

// ─────────────────────────────────────────────────────────────────────
// Shared STT factory — Deepgram Nova-3 streaming with MIP opt-out (ADR 0006)
// ─────────────────────────────────────────────────────────────────────
function createDeepgramSTT(): deepgram.STT {
  return new deepgram.STT({
    model: "nova-3",
    language: "en-US",
    smartFormat: true,
    interimResults: true,
    endpointing: 300,
    mipOptOut: true,
  });
}

// ─────────────────────────────────────────────────────────────────────
// Single export default agent — dispatches on lightweight ID-only metadata (ADR 0007)
// ─────────────────────────────────────────────────────────────────────
export default defineAgent({
  prewarm: async (proc: JobProcess) => {
    proc.userData.vad = await silero.VAD.load();
    console.log("[agent] VAD pre-warmed ✓");
  },

  entry: async (ctx: JobContext) => {
    console.log(`[worker] ENTRY CALLED for room: ${ctx.room.name}`);
    console.log(`[worker] Job ID: ${ctx.job.id}`);

    await ctx.connect();
    console.log("[worker] Connected to room ✓");

    let meta: InterviewJobMetadata;
    try {
      const rawMeta = ctx.job.metadata ?? "{}";
      console.log("[worker] Raw metadata:", rawMeta);
      meta = JSON.parse(rawMeta) as InterviewJobMetadata;
    } catch (e) {
      console.error("[worker] CRITICAL: Metadata parse failure", e);
      return;
    }

    if (!meta.attemptId || !meta.interviewId) {
      console.error(
        "[worker] CRITICAL: Missing required attemptId or interviewId in job metadata",
      );
      return;
    }

    console.log("[worker] Starting Interview Agent flow");
    await runInterviewAgent(ctx, meta);
  },
});

// ─────────────────────────────────────────────────────────────────────
// INTERVIEW AGENT
// ─────────────────────────────────────────────────────────────────────
async function runInterviewAgent(ctx: JobContext, meta: InterviewJobMetadata) {
  const vad = ctx.proc.userData.vad as silero.VAD;
  const apiClient = new WorkerApiClient();

  console.log(
    `[interview-agent] Fetching attempt context for attempt=${meta.attemptId}, interview=${meta.interviewId}`,
  );

  let questions: string[] = [];
  let resolvedUserName = meta.userName ?? "Candidate";

  try {
    const context = await apiClient.getAttemptContext(meta.attemptId);
    if (context.userName) {
      resolvedUserName = context.userName;
    }
    if (context.interview.plan?.modules?.length) {
      questions = context.interview.plan.modules.map((m) => m.anchorQuestion);
    } else if (context.interview.questions?.length) {
      questions = context.interview.questions;
    }
    console.log(
      `[interview-agent] Loaded plan for ${resolvedUserName} (${questions.length} modules)`,
    );
  } catch (err) {
    console.error(
      "[interview-agent] CRITICAL: Failed to fetch attempt context from Next.js API",
      err,
    );
    return;
  }

  const agent = new InterviewAgent(resolvedUserName, questions);

  const session = new voice.AgentSession({
    vad,
    stt: createDeepgramSTT(),
    llm: createLiveVoiceLLM({ temperature: 0.6 }),
    tts: createDeepgramTTS(),
    turnHandling: {
      endpointing: { minDelay: 800 },
      // Explicitly disabled to protect Net ₹0 Gemini Free Tier RPD (ADR 0008)
      preemptiveGeneration: { enabled: false },
    },
  });

  session.on(voice.AgentSessionEventTypes.UserInputTranscribed, (ev) => {
    const text = ev?.transcript ?? "";
    if (text) console.log(`[interview-agent] USER SAID: "${text}"`);
  });

  session.on(voice.AgentSessionEventTypes.AgentStateChanged, (ev) => {
    console.log(`[interview-agent] STATE: ${ev.newState}`);
  });

  session.on(voice.AgentSessionEventTypes.Error, (ev) => {
    console.error("[interview-agent] !! SESSION ERROR !!", ev);
  });

  session.on(voice.AgentSessionEventTypes.SpeechCreated, () => {
    console.log("[interview-agent] Agent is starting to speak...");
  });

  console.log("[interview-agent] Calling session.start()...");
  await session.start({ room: ctx.room, agent });
  console.log("[interview-agent] session.start() completed");

  console.log("[interview-agent] Generating first response...");
  const handle = session.generateReply({
    instructions: `
      Open with a warm, professional greeting for ${resolvedUserName}.
      Thank them for their time. Tell them you will begin the interview now.
      Then ask the first question from your list immediately.
    `,
  });
  console.log("[interview-agent] generateReply handle created:", !!handle);

  const transcript: { role: string; content: string }[] = [];

  session.on(voice.AgentSessionEventTypes.ConversationItemAdded, (ev) => {
    const item = ev.item;
    if (
      item.type === "message" &&
      (item.role === "user" || item.role === "assistant")
    ) {
      const content = item.textContent ?? "";
      if (content.trim()) {
        transcript.push({ role: item.role, content });
        console.log(
          `[interview-agent] [${item.role}]: ${content.slice(0, 80)}…`,
        );
      }
    }
  });

  await new Promise<void>((resolve) => {
    ctx.room.once("disconnected", () => {
      console.log("[interview-agent] Room disconnected → resolving.");
      resolve();
    });
    session.once(voice.AgentSessionEventTypes.Close, () => {
      console.log("[interview-agent] Session closed → resolving.");
      resolve();
    });
  });

  console.log(
    `[interview-agent] Ended. Transcript turns: ${transcript.length}`,
  );

  if (transcript.length > 0 && meta.interviewId && meta.userId) {
    try {
      await apiClient.submitFeedback({
        attemptId: meta.attemptId,
        interviewId: meta.interviewId,
        userId: meta.userId,
        transcript,
      });
      console.log("[interview-agent] Feedback saved ✓");
    } catch (err) {
      console.error("[interview-agent] Feedback POST error:", err);
    }
  }
}

// ─────────────────────────────────────────────────────────────────────
// Bootstrap — register this file as the interview_bot worker
// ─────────────────────────────────────────────────────────────────────
cli.runApp(
  new ServerOptions({
    agent: fileURLToPath(import.meta.url),
    agentName: "interview_bot",
  }),
);
