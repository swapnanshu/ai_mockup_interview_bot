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
import * as google from "@livekit/agents-plugin-google";
import * as elevenlabs from "@livekit/agents-plugin-elevenlabs";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { InterviewAgent } from "./interviewAgent.js";
import type { InterviewJobMetadata } from "./types.js";

dotenv.config({ path: ".env.local" });

// ─────────────────────────────────────────────────────────────────────
// Shared TTS factory — ElevenLabs Rachel, turbo streaming (~250 ms)
// ─────────────────────────────────────────────────────────────────────
function createRachelTTS(): elevenlabs.TTS {
  return new elevenlabs.TTS({
    voiceId: "21m00Tcm4TlvDq8ikWAM", // Rachel
    modelID: "eleven_turbo_v2_5",
  });
}

// ─────────────────────────────────────────────────────────────────────
// Shared STT factory — Deepgram Nova-3 streaming
// ─────────────────────────────────────────────────────────────────────
function createDeepgramSTT(): deepgram.STT {
  return new deepgram.STT({
    model: "nova-3",
    language: "en-US",
    smartFormat: true,
    interimResults: true,
    endpointing: 300,
  });
}

// ─────────────────────────────────────────────────────────────────────
// Shared LLM factory — Gemini 3 Flash (fastest available)
// NOTE: model name must be in ChatModels list from @livekit/agents-plugin-google
// ─────────────────────────────────────────────────────────────────────
function createGeminiLLM(temperature = 0.7): google.LLM {
  return new google.LLM({
    model: "gemini-3-flash-preview",
    temperature,
  });
}

// ─────────────────────────────────────────────────────────────────────
// Single export default agent — routes on metadata.mode
// The worker registers with NO agentName (catch-all).
// The token route must NOT set agentName in RoomAgentDispatch
// for automatic catch-all dispatch to work.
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
      meta = JSON.parse(rawMeta);
    } catch (e) {
      console.error("[worker] CRITICAL: Metadata parse failure", e);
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

  console.log(
    `[interview-agent] Starting for ${meta.userName}, interview: ${meta.interviewId}`,
  );

  // The agent holds instructions + optional per-agent overrides.
  // STT/LLM/TTS defaults come from the session; agent can override.
  const agent = new InterviewAgent(
    meta.userName ?? "Candidate",
    [],
  );

  const session = new voice.AgentSession({
    vad,
    stt: createDeepgramSTT(),
    llm: createGeminiLLM(0.7),
    tts: createRachelTTS(),
    turnHandling: {
      endpointing: { minDelay: 800 },
    },
  });

  session.on(voice.AgentSessionEventTypes.UserInputTranscribed, (ev: any) => {
    const text = ev?.message?.textContent || ev?.transcript || "";
    if (text) console.log(`[interview-agent] USER SAID: "${text}"`);
  });

  session.on(voice.AgentSessionEventTypes.AgentStateChanged, (ev: any) => {
    const state = typeof ev === "string" ? ev : ev?.state;
    console.log(`[interview-agent] STATE: ${state}`);
  });

  session.on(voice.AgentSessionEventTypes.Error, (ev) => {
    console.error("[interview-agent] !! SESSION ERROR !!", ev);
  });

  session.on(voice.AgentSessionEventTypes.SpeechCreated, () => {
    console.log("[interview-agent] Agent is starting to speak...");
  });

  // Start the session — agent joins the room and begins listening
  console.log("[interview-agent] Calling session.start()...");
  await session.start({ room: ctx.room, agent });
  console.log("[interview-agent] session.start() completed");

  console.log("[interview-agent] Generating first response...");
  const handle = session.generateReply({
    instructions: `
      Open with a warm, professional greeting for ${meta.userName ?? "the candidate"}.
      Thank them for their time. Tell them you will begin the interview now.
      Then ask the first question from your list immediately.
    `,
  });
  console.log("[interview-agent] generateReply handle created:", !!handle);

  // ── Collect in-memory transcript ────────────────────────────────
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

  // ── Wait for session to close ────────────────────────────────────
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

  // ── POST transcript → Next.js for Gemini feedback generation ────
  if (transcript.length > 0 && meta.interviewId && meta.userId) {
    const baseUrl = process.env.NEXTJS_BASE_URL ?? "http://localhost:3000";
    try {
      const res = await fetch(`${baseUrl}/api/interviews/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          interviewId: meta.interviewId,
          userId: meta.userId,
          transcript,
        }),
      });
      if (!res.ok) {
        console.error(
          "[interview-agent] Feedback POST failed:",
          await res.text(),
        );
      } else {
        console.log("[interview-agent] Feedback saved ✓");
      }
    } catch (err) {
      console.error("[interview-agent] Feedback POST error:", err);
    }
  }
}

// ─────────────────────────────────────────────────────────────────────
// Bootstrap — register this file as the default catch-all worker
// ─────────────────────────────────────────────────────────────────────
cli.runApp(
  new ServerOptions({
    agent: fileURLToPath(import.meta.url),
    agentName: "interview_bot",
  }),
);
