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
import * as livekit from "@livekit/agents-plugin-livekit";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { WorkerApiClient, type EndReason } from "./apiClient.js";
import { InterviewAgent } from "./interviewAgent.js";
import { createLiveVoiceLLM } from "./llm.js";
import {
  InterviewSessionState,
  buildFallbackPlan,
} from "./sessionState.js";
import type { InterviewJobMetadata } from "./types.js";

dotenv.config({ path: ".env.local" });

const STATE_TOPIC = "interview.state";
const CONTROL_TOPIC = "interview.control";
const WATCHDOG_TICK_MS = 1_000;
const THINKING_PAUSE_MAX_MS = 20_000;

const IDLE_CHECKIN_MESSAGE =
  "Are you still there? Take a moment if you need, or let me know whenever you are ready to continue.";

const IDLE_DISCONNECT_MESSAGE =
  "It looks like you stepped away, so I will wrap up our session here. Everything you shared so far has been saved to your dashboard.";

const HARD_CUTOFF_MESSAGE =
  "We have reached the end of our scheduled time today. Thank you for walking through these questions with me, and your feedback report will be ready on your dashboard shortly.";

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

  let resolvedUserName = meta.userName ?? "Candidate";
  let role = "Software Engineer";
  let level: "entry" | "mid" | "senior" = "mid";
  let interviewType: "technical" | "behavioral" | "mixed" = "mixed";
  let durationPreset: "quick_drill" | "full_mock" = "quick_drill";
  let plan;

  try {
    const context = await apiClient.getAttemptContext(meta.attemptId);
    if (context.userName) {
      resolvedUserName = context.userName;
    }
    role = context.interview.role || role;
    level = context.interview.level ?? level;
    interviewType = context.interview.interviewType ?? interviewType;
    durationPreset = context.interview.durationPreset ?? durationPreset;

    if (context.interview.plan?.modules?.length) {
      plan = context.interview.plan;
    } else {
      plan = buildFallbackPlan(
        context.interview.questions ?? [],
        durationPreset,
      );
    }

    console.log(
      `[interview-agent] Loaded plan for ${resolvedUserName} (${plan.modules.length} modules, ${durationPreset})`,
    );
  } catch (err) {
    console.error(
      "[interview-agent] CRITICAL: Failed to fetch attempt context from Next.js API",
      err,
    );
    return;
  }

  const sessionState = new InterviewSessionState({
    plan,
    durationPreset,
  });

  const textEncoder = new TextEncoder();

  const publishStateEvent = async (
    payload: Record<string, unknown>,
  ): Promise<void> => {
    try {
      const localParticipant = ctx.room.localParticipant;
      if (!localParticipant) return;
      const bytes = textEncoder.encode(JSON.stringify(payload));
      await localParticipant.publishData(bytes, {
        reliable: true,
        topic: STATE_TOPIC,
      });
    } catch (err) {
      console.warn("[interview-agent] Failed to publish state event:", err);
    }
  };

  let checkpointChain: Promise<void> = Promise.resolve();
  const persistCheckpoint = (trigger: string): Promise<void> => {
    checkpointChain = checkpointChain
      .then(async () => {
        const payload = sessionState.toCheckpointPayload();
        await apiClient.saveCheckpoint(meta.attemptId, payload);
        console.log(
          `[interview-agent] Checkpoint saved (${trigger}): ${payload.transcript.length} turns, ${payload.nudges.length} nudges, ${payload.durationSec}s`,
        );
      })
      .catch((err) => {
        console.error(
          `[interview-agent] Checkpoint write failed (${trigger}):`,
          err,
        );
      });
    return checkpointChain;
  };

  let sessionRef: voice.AgentSession | null = null;
  let disconnectInitiated = false;
  const disconnectRoom = async (reason: EndReason): Promise<void> => {
    if (disconnectInitiated) return;
    disconnectInitiated = true;
    sessionState.markEnded(reason);
    console.log(`[interview-agent] Disconnecting room (reason=${reason})`);
    try {
      sessionRef?.shutdown({ drain: false });
    } catch (err) {
      console.warn("[interview-agent] Session shutdown warning:", err);
    }
    try {
      await ctx.room.disconnect();
    } catch (err) {
      console.warn("[interview-agent] Room disconnect warning:", err);
    }
  };

  const agent = new InterviewAgent({
    userName: resolvedUserName,
    role,
    level,
    interviewType,
    plan,
    state: sessionState,
    onModuleAdvanced: async (result) => {
      console.log(
        `[interview-agent] Advanced to module ${result.moduleIndex + 1}/${result.totalModules}: ${result.currentModule.title} (${result.currentModule.id})`,
      );
      await publishStateEvent({
        type: "module_progress",
        moduleIndex: result.moduleIndex,
        totalModules: result.totalModules,
        moduleTitle: result.currentModule.title,
      });
      // Non-blocking incremental Firestore checkpoint on module transition (ADR 0010)
      void persistCheckpoint(`advance_module:${result.currentModule.id}`);
    },
    onNudgeLogged: async (nudge) => {
      console.log(
        `[interview-agent] Nudge logged on ${nudge.moduleId} (${nudge.turnId}): ${nudge.reason}`,
      );
      await publishStateEvent({
        type: "nudge_logged",
        moduleId: nudge.moduleId,
      });
    },
    onInterviewEnd: async (reason) => {
      console.log(`[interview-agent] end_interview tool completed: ${reason}`);
      await persistCheckpoint("end_interview");
      await disconnectRoom("completed");
    },
  });

  const session = new voice.AgentSession({
    vad,
    stt: createDeepgramSTT(),
    llm: createLiveVoiceLLM({ temperature: 0.6 }),
    tts: createDeepgramTTS(),
    turnHandling: {
      // LiveKit Semantic Turn Detector + Silero VAD with adaptive delays (ADR 0008)
      turnDetection: new livekit.turnDetector.EnglishModel(),
      endpointing: {
        mode: "dynamic",
        minDelay: 600,
        maxDelay: 2500,
      },
      // Natural barge-in during Q&A; opening greeting and closing farewell override allowInterruptions: false (ADR 0010)
      interruption: {
        enabled: true,
        discardAudioIfUninterruptible: true,
      },
      // Explicitly disabled to protect Net ₹0 Gemini Free Tier RPD (ADR 0008)
      preemptiveGeneration: { enabled: false },
    },
  });
  sessionRef = session;

  const textDecoder = new TextDecoder();
  let thinkingPauseTimeout: ReturnType<typeof setTimeout> | null = null;

  const setThinkingPauseState = async (
    active: boolean,
    autoResumed = false,
  ): Promise<void> => {
    if (thinkingPauseTimeout) {
      clearTimeout(thinkingPauseTimeout);
      thinkingPauseTimeout = null;
    }

    sessionState.setThinkingPause(active);

    try {
      if (active) {
        session.pauseReplyAuthorization();
        thinkingPauseTimeout = setTimeout(() => {
          console.log(
            "[interview-agent] Thinking Pause 20s cap reached → resuming turn handling.",
          );
          void setThinkingPauseState(false, true);
        }, THINKING_PAUSE_MAX_MS);
      } else {
        session.resumeReplyAuthorization();
      }
    } catch (err) {
      console.warn(
        "[interview-agent] Failed to toggle reply authorization for Thinking Pause:",
        err,
      );
    }

    await publishStateEvent({
      type: "thinking_pause_state",
      active,
      autoResumed,
      maxDurationSec: THINKING_PAUSE_MAX_MS / 1000,
    });
  };

  const handleControlData = (
    payload: Uint8Array,
    _participant?: unknown,
    _kind?: unknown,
    topic?: string,
  ) => {
    if (topic !== CONTROL_TOPIC || sessionState.ended) {
      return;
    }
    try {
      const raw = textDecoder.decode(payload);
      const data = JSON.parse(raw) as { type?: string; active?: unknown };
      if (data.type === "thinking_pause" && typeof data.active === "boolean") {
        console.log(
          `[interview-agent] Thinking Pause ${data.active ? "ACTIVATED" : "RESUMED"} by candidate`,
        );
        void setThinkingPauseState(data.active, false);
      }
    } catch (err) {
      console.warn("[interview-agent] Invalid control message payload:", err);
    }
  };

  ctx.room.on("dataReceived", handleControlData);

  let isAgentSpeaking = false;

  session.on(voice.AgentSessionEventTypes.UserInputTranscribed, (ev) => {
    const text = ev?.transcript ?? "";
    if (text.trim()) {
      sessionState.recordUserActivity();
      console.log(`[interview-agent] USER SAID: "${text}"`);
    }
  });

  session.on(voice.AgentSessionEventTypes.AgentStateChanged, (ev) => {
    console.log(`[interview-agent] STATE: ${ev.newState}`);
    isAgentSpeaking = ev.newState === "speaking" || ev.newState === "thinking";
    // Reset idle timer when the agent finishes speaking and hands the floor to the user
    if (ev.newState === "listening") {
      sessionState.recordUserActivity();
    }
    void publishStateEvent({
      type: "agent_state",
      state: ev.newState,
    });
  });

  session.on(voice.AgentSessionEventTypes.Error, (ev) => {
    console.error("[interview-agent] !! SESSION ERROR !!", ev);
  });

  session.on(voice.AgentSessionEventTypes.SpeechCreated, () => {
    console.log("[interview-agent] Agent is starting to speak...");
  });

  session.on(voice.AgentSessionEventTypes.ConversationItemAdded, (ev) => {
    const item = ev.item;
    if (
      item.type === "message" &&
      (item.role === "user" || item.role === "assistant")
    ) {
      const content = item.textContent ?? "";
      const isCheckIn = content.trim() === IDLE_CHECKIN_MESSAGE;
      const recorded = sessionState.recordTurn(item.role, content, Date.now(), {
        countAsProbe: !isCheckIn,
      });
      if (recorded) {
        console.log(
          `[interview-agent] [${recorded.turnId} | ${recorded.moduleId} | ${recorded.role}]: ${recorded.content.slice(0, 80)}…`,
        );
      }
    }
  });

  console.log("[interview-agent] Waiting for candidate participant...");
  await ctx.waitForParticipant();
  console.log("[interview-agent] Calling session.start()...");
  await session.start({ room: ctx.room, agent });
  console.log("[interview-agent] session.start() completed");

  // Publish initial module progress and timer sync to the client
  await publishStateEvent({
    type: "module_progress",
    moduleIndex: sessionState.currentModuleIndex,
    totalModules: sessionState.totalModules,
    moduleTitle: sessionState.currentModule.title,
  });
  await publishStateEvent({
    type: "timer_sync",
    elapsedSec: 0,
    targetDurationSec: sessionState.budget.targetDurationSec,
    hardCutoffSec: sessionState.budget.hardCutoffSec,
    softWrapUp: false,
  });

  // Start pacing & idle watchdog (1s tick, ADR 0008 / ADR 0010)
  let watchdogBusy = false;
  const watchdogTimer = setInterval(() => {
    if (watchdogBusy || sessionState.ended) {
      return;
    }

    // Do not penalize candidate idle time while the agent is actively speaking/thinking
    if (isAgentSpeaking) {
      sessionState.recordUserActivity();
    }

    const tick = sessionState.evaluateWatchdog(Date.now());

    if (tick.shouldSyncTimer) {
      void publishStateEvent({
        type: "timer_sync",
        elapsedSec: tick.elapsedSec,
        targetDurationSec: sessionState.budget.targetDurationSec,
        hardCutoffSec: sessionState.budget.hardCutoffSec,
        softWrapUp: sessionState.softWrapUpTriggered,
      });
    }

    if (tick.shouldTriggerHardCutoff) {
      if (!sessionState.markEnded("hard_cutoff")) return;
      watchdogBusy = true;
      clearInterval(watchdogTimer);
  if (thinkingPauseTimeout) {
    clearTimeout(thinkingPauseTimeout);
    thinkingPauseTimeout = null;
  }
  ctx.room.off("dataReceived", handleControlData);
      void (async () => {
        console.log(
          `[interview-agent] Hard cutoff reached at ${tick.elapsedSec}s (${durationPreset}).`,
        );
        try {
          const closingHandle = session.say(HARD_CUTOFF_MESSAGE, {
            allowInterruptions: false,
            addToChatCtx: true,
          });
          await closingHandle.waitForPlayout();
          await new Promise((resolve) => setTimeout(resolve, 600));
        } catch (err) {
          console.error(
            "[interview-agent] Hard cutoff closing speech error:",
            err,
          );
        }
        await persistCheckpoint("hard_cutoff");
        await disconnectRoom("hard_cutoff");
      })();
      return;
    }

    if (tick.shouldTriggerSoftWrapUp) {
      console.log(
        `[interview-agent] Soft wrap-up threshold reached at ${tick.elapsedSec}s (${durationPreset}).`,
      );
      void (async () => {
        try {
          const updatedCtx = session.chatCtx.copy();
          updatedCtx.addMessage({
            role: "system",
            content:
              "SOFT WRAP-UP REACHED: Finish the current competency module concisely after the candidate's current answer and call end_interview. Do not start any new modules.",
          });
          await agent.updateChatCtx(updatedCtx);
        } catch (err) {
          console.warn(
            "[interview-agent] Failed to inject soft wrap-up directive:",
            err,
          );
        }
      })();
    }

    if (tick.shouldTriggerIdleDisconnect) {
      if (!sessionState.markEnded("idle_timeout")) return;
      watchdogBusy = true;
      clearInterval(watchdogTimer);
  if (thinkingPauseTimeout) {
    clearTimeout(thinkingPauseTimeout);
    thinkingPauseTimeout = null;
  }
  ctx.room.off("dataReceived", handleControlData);
      void (async () => {
        console.log(
          `[interview-agent] Idle auto-disconnect triggered after 45s silence.`,
        );
        try {
          const idleCloseHandle = session.say(IDLE_DISCONNECT_MESSAGE, {
            allowInterruptions: false,
            addToChatCtx: true,
          });
          await idleCloseHandle.waitForPlayout();
          await new Promise((resolve) => setTimeout(resolve, 600));
        } catch (err) {
          console.error(
            "[interview-agent] Idle disconnect closing speech error:",
            err,
          );
        }
        await persistCheckpoint("idle_timeout");
        await disconnectRoom("idle_timeout");
      })();
      return;
    }

    if (tick.shouldTriggerIdleCheckIn) {
      console.log(
        "[interview-agent] 30s idle silence detected → playing check-in prompt.",
      );
      try {
        session.say(IDLE_CHECKIN_MESSAGE, {
          allowInterruptions: true,
          addToChatCtx: false,
        });
      } catch (err) {
        console.warn("[interview-agent] Idle check-in speech error:", err);
      }
    }
  }, WATCHDOG_TICK_MS);

  console.log("[interview-agent] Generating opening greeting...");
  const greetingHandle = session.generateReply({
    allowInterruptions: false,
    instructions: [
      `Open with a warm, concise, professional greeting for ${resolvedUserName} for this ${level}-level ${role} mock interview.`,
      "Thank them for their time and let them know you will begin right away.",
      `Then immediately ask the first anchor question naturally: ${sessionState.currentModule.anchorQuestion}`,
      "Keep the entire opening under 3 short sentences with zero markdown or special characters.",
    ].join(" "),
  });
  console.log(
    "[interview-agent] generateReply handle created:",
    !!greetingHandle,
  );

  await new Promise<void>((resolve) => {
    let resolved = false;
    const finish = (source: string) => {
      if (resolved) return;
      resolved = true;
      console.log(`[interview-agent] ${source} → resolving.`);
      resolve();
    };

    ctx.room.once("disconnected", () => finish("Room disconnected"));
    session.once(voice.AgentSessionEventTypes.Close, () =>
      finish("Session closed"),
    );
  });

  clearInterval(watchdogTimer);
  if (thinkingPauseTimeout) {
    clearTimeout(thinkingPauseTimeout);
    thinkingPauseTimeout = null;
  }
  ctx.room.off("dataReceived", handleControlData);

  if (!sessionState.ended) {
    sessionState.markEnded("disconnected");
  }

  const finalEndReason: EndReason = sessionState.endReason ?? "disconnected";
  const finalDurationSec = sessionState.getElapsedSec();

  console.log(
    `[interview-agent] Ended (reason=${finalEndReason}, duration=${finalDurationSec}s, turns=${sessionState.turns.length}, nudges=${sessionState.nudges.length})`,
  );

  // Flush final transcript checkpoint before posting feedback
  await persistCheckpoint("final_disconnect");

  if (sessionState.turns.length > 0 && meta.interviewId && meta.userId) {
    try {
      await apiClient.submitFeedback({
        attemptId: meta.attemptId,
        interviewId: meta.interviewId,
        userId: meta.userId,
        transcript: [...sessionState.turns],
        nudges: [...sessionState.nudges],
        durationSec: finalDurationSec,
        endReason: finalEndReason,
      });
      console.log("[interview-agent] Feedback submitted ✓");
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
