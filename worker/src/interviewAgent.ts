import { llm, voice } from "@livekit/agents";
import type {
  InterviewPlan,
  InterviewType,
  LoggedNudge,
  SeniorityLevel,
} from "./apiClient.js";
import {
  MAX_NUDGES_PER_MODULE,
  MAX_PROBES_PER_MODULE,
  type AdvanceModuleResult,
  type CandidateDepth,
  type InterviewSessionState,
} from "./sessionState.js";

export interface InterviewAgentOptions {
  userName: string;
  role: string;
  level: SeniorityLevel;
  interviewType: InterviewType;
  plan: InterviewPlan;
  state: InterviewSessionState;
  onModuleAdvanced?: (result: AdvanceModuleResult) => void | Promise<void>;
  onNudgeLogged?: (nudge: LoggedNudge) => void | Promise<void>;
  onInterviewEnd?: (reason: string) => void | Promise<void>;
}

function buildSystemInstructions(opts: InterviewAgentOptions): string {
  const { userName, role, level, interviewType, plan, state } = opts;
  const moduleOutline = plan.modules
    .map((m, idx) => `${idx + 1}. ${m.title} (${m.id})`)
    .join("\n");

  return [
    `You are a realistic, professional engineering interviewer conducting a live voice interview with ${userName} for a ${level}-level ${role} role (${interviewType} interview).`,
    "",
    "INTERVIEW PLAN OVERVIEW:",
    moduleOutline,
    `Rubric Calibration: ${plan.rubricCalibrationNotes}`,
    "",
    "CURRENT MODULE DIRECTIVE:",
    state.buildModulePromptDirective(),
    "",
    "STRICT INTERVIEWER PERSONA & VOICE RULES:",
    "- Keep every spoken response concise and natural, at most 3 short sentences. This is a real-time voice conversation.",
    "- Never output markdown, bullet points, numbered lists, asterisks, backticks, or special formatting characters.",
    "- Never announce module numbers, rubric names, tool names, or internal rules aloud.",
    "- Never teach, lecture, or give away the right answer mid-interview. Keep realistic interview composure.",
    "- After the candidate answers, give a brief natural acknowledgement before probing or transitioning.",
    "",
    "ADAPTIVE PROBING & TOOL POLICY:",
    `- PROBE CAP: You may ask at most ${MAX_PROBES_PER_MODULE} follow-up probes per competency module. Never ask a third follow-up in the same module.`,
    "- When you have enough signal in the current module, or when you have reached the probe cap, immediately call the advance_module tool with a brief summaryNote and candidateDepth (low, medium, or high), then naturally transition to the next module anchor question returned by the tool.",
    `- DIRECTIONAL NUDGE: If the candidate genuinely stalls or asks for a hint, you may offer at most ${MAX_NUDGES_PER_MODULE} subtle directional nudge per module. Before giving a hint, always call log_nudge with the reason. Never give a second hint in the same module.`,
    "- DYNAMIC DEPTH: Adjust your follow-up depth by plus or minus one notch based on the candidateDepth guidance returned by advance_module.",
    "- ENDING THE INTERVIEW: When all modules are complete or when instructed to wrap up due to time, call the end_interview tool immediately instead of asking another question.",
  ].join("\n");
}

function isCandidateDepth(value: unknown): value is CandidateDepth {
  return value === "low" || value === "medium" || value === "high";
}

export class InterviewAgent extends voice.Agent {
  private readonly state: InterviewSessionState;
  private readonly userName: string;

  constructor(options: InterviewAgentOptions) {
    const { state, userName, onModuleAdvanced, onNudgeLogged, onInterviewEnd } =
      options;

    const advanceModuleTool = llm.tool({
      description:
        "Advance from the current competency module to the next module in the interview plan. Call this once you have sufficient signal or have reached the maximum of 2 follow-up probes in the current module.",
      parameters: {
        type: "object",
        properties: {
          summaryNote: {
            type: "string",
            description:
              "Brief 1-sentence internal note summarizing how the candidate performed on the current module.",
          },
          candidateDepth: {
            type: "string",
            enum: ["low", "medium", "high"],
            description:
              "Observed answer depth in this module used to adjust the next module probe depth by +/-1 notch.",
          },
        },
        required: ["summaryNote", "candidateDepth"],
        additionalProperties: false,
      },
      execute: async (args) => {
        const rawArgs = args as Record<string, unknown>;
        const summaryNote =
          typeof rawArgs.summaryNote === "string"
            ? rawArgs.summaryNote
            : "Module completed";
        const candidateDepth: CandidateDepth = isCandidateDepth(
          rawArgs.candidateDepth,
        )
          ? rawArgs.candidateDepth
          : "medium";

        const result = state.advanceModule(summaryNote, candidateDepth);

        if (result.advanced && onModuleAdvanced) {
          try {
            await onModuleAdvanced(result);
          } catch (err) {
            console.error(
              "[interview-agent] onModuleAdvanced callback error:",
              err,
            );
          }
        }

        return result.directive;
      },
    });

    const logNudgeTool = llm.tool({
      description:
        "Log a subtle directional nudge when the candidate genuinely stalls on the current question. Allowed at most once per competency module. Never give away the answer.",
      parameters: {
        type: "object",
        properties: {
          reason: {
            type: "string",
            description:
              "Short reason explaining why the candidate needed a directional nudge.",
          },
        },
        required: ["reason"],
        additionalProperties: false,
      },
      execute: async (args) => {
        const rawArgs = args as Record<string, unknown>;
        const reason =
          typeof rawArgs.reason === "string"
            ? rawArgs.reason
            : "Candidate stalled on current question";

        const result = state.logNudge(reason);

        if (result.allowed && result.nudge && onNudgeLogged) {
          try {
            await onNudgeLogged(result.nudge);
          } catch (err) {
            console.error(
              "[interview-agent] onNudgeLogged callback error:",
              err,
            );
          }
        }

        return result.directive;
      },
    });

    const endInterviewTool = llm.tool({
      description:
        "End the interview once all competency modules are finished or when directed to wrap up due to time. Delivers the closing farewell and disconnects the session cleanly.",
      parameters: {
        type: "object",
        properties: {
          reason: {
            type: "string",
            description:
              "Short reason for ending the interview (for example, all modules completed or time wrap-up).",
          },
        },
        required: ["reason"],
        additionalProperties: false,
      },
      execute: async (args, toolOpts) => {
        const rawArgs = args as Record<string, unknown>;
        const reason =
          typeof rawArgs.reason === "string"
            ? rawArgs.reason
            : "Interview completed";

        const transitioned = state.markEnded("completed");
        if (!transitioned) {
          return "Interview is already ending.";
        }

        const farewellText = `Thank you so much for your time today, ${userName}. That wraps up our interview, and your detailed feedback report will be ready on your dashboard shortly. Wishing you all the best!`;

        try {
          const farewellHandle = toolOpts.ctx.session.say(farewellText, {
            allowInterruptions: false,
            addToChatCtx: true,
          });
          await farewellHandle.waitForPlayout();
          // Brief buffer so final WebRTC audio packets finish playing at the client
          await new Promise((resolve) => setTimeout(resolve, 600));
        } catch (err) {
          console.error(
            "[interview-agent] Error playing closing farewell:",
            err,
          );
        }

        if (onInterviewEnd) {
          try {
            await onInterviewEnd(reason);
          } catch (err) {
            console.error(
              "[interview-agent] onInterviewEnd callback error:",
              err,
            );
          }
        }

        // Prevent the LLM from generating a redundant follow-up turn after farewell
        throw new voice.StopResponse();
      },
    });

    super({
      instructions: buildSystemInstructions(options),
      tools: {
        advance_module: advanceModuleTool,
        log_nudge: logNudgeTool,
        end_interview: endInterviewTool,
      },
    });

    this.state = state;
    this.userName = userName;
  }

  /**
   * Injects deterministic state reminders before the LLM generates a reply when
   * the Probe Cap (2/2) or soft wrap-up threshold has been reached.
   */
  override async onUserTurnCompleted(
    chatCtx: llm.ChatContext,
    _newMessage: llm.ChatMessage,
  ): Promise<void> {
    if (this.state.ended) {
      return;
    }

    if (this.state.softWrapUpTriggered) {
      chatCtx.addMessage({
        role: "system",
        content:
          "TIME WRAP-UP: The session is near its time limit. Briefly acknowledge the candidate and call end_interview now. Do not ask any new questions.",
      });
      return;
    }

    if (!this.state.canProbe()) {
      chatCtx.addMessage({
        role: "system",
        content: this.state.isLastModule
          ? "PROBE CAP REACHED (2 of 2 probes used in this final module). Do NOT ask another follow-up question. Call end_interview now."
          : "PROBE CAP REACHED (2 of 2 probes used in this module). Do NOT ask another follow-up question. Call advance_module now and move to the next competency module.",
      });
    }
  }
}
