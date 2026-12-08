import type {
  CheckpointPayload,
  CompetencyModule,
  DurationPreset,
  EndReason,
  InterviewPlan,
  LoggedNudge,
  Turn,
} from "./apiClient.js";

export const MAX_PROBES_PER_MODULE = 2;
export const MAX_NUDGES_PER_MODULE = 1;
export const IDLE_CHECKIN_MS = 30_000;
export const IDLE_DISCONNECT_MS = 45_000;
export const TIMER_SYNC_INTERVAL_SEC = 10;

export type CandidateDepth = "low" | "medium" | "high";

export interface DurationBudget {
  targetDurationSec: number;
  softWrapUpSec: number;
  hardCutoffSec: number;
}

export const DURATION_BUDGETS: Record<DurationPreset, DurationBudget> = {
  quick_drill: {
    targetDurationSec: 8 * 60, // 8:00
    softWrapUpSec: 7 * 60, // 7:00
    hardCutoffSec: 9 * 60 + 30, // 9:30
  },
  full_mock: {
    targetDurationSec: 15 * 60, // 15:00
    softWrapUpSec: 13 * 60 + 30, // 13:30
    hardCutoffSec: 16 * 60 + 30, // 16:30
  },
};

export interface ModuleSummaryRecord {
  moduleId: string;
  summaryNote: string;
  candidateDepth: CandidateDepth;
}

export interface AdvanceModuleResult {
  advanced: boolean;
  completed: boolean;
  previousModule: CompetencyModule;
  currentModule: CompetencyModule;
  moduleIndex: number;
  totalModules: number;
  directive: string;
}

export interface LogNudgeResult {
  allowed: boolean;
  nudge: LoggedNudge | null;
  directive: string;
}

export interface WatchdogEvaluation {
  elapsedSec: number;
  shouldTriggerSoftWrapUp: boolean;
  shouldTriggerHardCutoff: boolean;
  shouldTriggerIdleCheckIn: boolean;
  shouldTriggerIdleDisconnect: boolean;
  shouldSyncTimer: boolean;
}

export interface InterviewSessionStateOptions {
  plan: InterviewPlan;
  durationPreset: DurationPreset;
  startedAtMs?: number;
  initialTranscript?: Turn[];
  initialNudges?: LoggedNudge[];
}

/**
 * Converts a legacy flat questions array into a valid v1 InterviewPlan
 * so the state machine always operates on structured CompetencyModules.
 */
export function buildFallbackPlan(
  questions: string[],
  durationPreset: DurationPreset,
): InterviewPlan {
  const safeQuestions =
    questions.length > 0
      ? questions
      : [
          "Walk me through a recent technical project you built and the key engineering decisions you made.",
        ];
  const budget = DURATION_BUDGETS[durationPreset] ?? DURATION_BUDGETS.quick_drill;
  const perModuleSec = Math.max(
    90,
    Math.floor(budget.targetDurationSec / safeQuestions.length),
  );

  return {
    version: 1,
    rubricCalibrationNotes:
      "Evaluate technical accuracy, structured thinking, ownership, and communication clarity.",
    modules: safeQuestions.map((anchorQuestion, idx) => ({
      id: `mod-${idx + 1}`,
      title: `Topic ${idx + 1}`,
      anchorQuestion,
      targetZones: [
        "Technical & Domain Mastery",
        "Problem Solving & Structured Thinking",
        "Communication & Clarity",
      ],
      expectedSignals: [
        "Clear explanation of trade-offs",
        "Concrete personal examples",
      ],
      redFlags: ["Vague or surface-level statements without specifics"],
      probeAngles: ["Ask for a concrete trade-off or failure mode"],
      targetDurationSec: perModuleSec,
    })),
  };
}

function formatTurnId(sequenceNumber: number): string {
  return `t-${String(sequenceNumber).padStart(3, "0")}`;
}

function buildDepthGuidance(depth: CandidateDepth): string {
  switch (depth) {
    case "high":
      return "Depth adjustment (+1 notch): Candidate showed strong mastery in the previous module. Push harder on edge cases, scale trade-offs, failure modes, and architectural nuances.";
    case "low":
      return "Depth adjustment (-1 notch): Candidate struggled in the previous module. Keep follow-ups focused on core fundamentals and concrete first-principles reasoning without giving away answers.";
    default:
      return "Depth adjustment (baseline): Probe at the target role and seniority level, asking for concrete specifics and trade-offs.";
  }
}

/**
 * Pure deterministic runtime state manager for an active interview session.
 * Enforces Probe Cap = 2, max 1 Directional Nudge per module, monotonic turnId/moduleId tagging,
 * and duration/idle watchdog thresholds (ADRs 0004, 0007, 0008, 0010).
 */
export class InterviewSessionState {
  private readonly plan: InterviewPlan;
  private readonly durationPreset: DurationPreset;
  private readonly startedAtMs: number;

  private _currentModuleIndex = 0;
  private _probesInCurrentModule = 0;
  private _nudgesInCurrentModule = 0;
  private _awaitingAssistantFollowUp = false;
  private _lastCandidateDepth: CandidateDepth = "medium";

  private readonly _turns: Turn[] = [];
  private readonly _nudges: LoggedNudge[] = [];
  private readonly _moduleSummaries: ModuleSummaryRecord[] = [];
  private _nextTurnSeq = 1;

  private _lastUserActivityMs: number;
  private _thinkingPauseActive = false;
  private _softWrapUpTriggered = false;
  private _idleCheckInSent = false;
  private _ended = false;
  private _endReason: EndReason | null = null;
  private _lastTimerSyncSec = -TIMER_SYNC_INTERVAL_SEC;

  constructor(options: InterviewSessionStateOptions) {
    if (!options.plan?.modules || options.plan.modules.length === 0) {
      throw new Error("InterviewPlan must contain at least one CompetencyModule");
    }

    this.plan = options.plan;
    this.durationPreset = options.durationPreset;
    this.startedAtMs = options.startedAtMs ?? Date.now();
    this._lastUserActivityMs = this.startedAtMs;

    if (options.initialTranscript?.length) {
      this._turns.push(...options.initialTranscript);
      this._nextTurnSeq = options.initialTranscript.length + 1;
    }

    if (options.initialNudges?.length) {
      this._nudges.push(...options.initialNudges);
    }
  }

  get currentModuleIndex(): number {
    return this._currentModuleIndex;
  }

  get totalModules(): number {
    return this.plan.modules.length;
  }

  get currentModule(): CompetencyModule {
    const idx = Math.min(this._currentModuleIndex, this.plan.modules.length - 1);
    return this.plan.modules[idx]!;
  }

  get activeModuleId(): string {
    return this.currentModule.id;
  }

  get isLastModule(): boolean {
    return this._currentModuleIndex >= this.plan.modules.length - 1;
  }

  get probesInCurrentModule(): number {
    return this._probesInCurrentModule;
  }

  get nudgesInCurrentModule(): number {
    return this._nudgesInCurrentModule;
  }

  get lastCandidateDepth(): CandidateDepth {
    return this._lastCandidateDepth;
  }

  get turns(): readonly Turn[] {
    return this._turns;
  }

  get nudges(): readonly LoggedNudge[] {
    return this._nudges;
  }

  get moduleSummaries(): readonly ModuleSummaryRecord[] {
    return this._moduleSummaries;
  }

  get lastUserActivityMs(): number {
    return this._lastUserActivityMs;
  }

  get thinkingPauseActive(): boolean {
    return this._thinkingPauseActive;
  }

  get softWrapUpTriggered(): boolean {
    return this._softWrapUpTriggered;
  }

  get idleCheckInSent(): boolean {
    return this._idleCheckInSent;
  }

  get ended(): boolean {
    return this._ended;
  }

  get endReason(): EndReason | null {
    return this._endReason;
  }

  get budget(): DurationBudget {
    return DURATION_BUDGETS[this.durationPreset] ?? DURATION_BUDGETS.quick_drill;
  }

  getElapsedSec(nowMs: number = Date.now()): number {
    return Math.max(0, Math.floor((nowMs - this.startedAtMs) / 1000));
  }

  /**
   * Returns true if the agent is still allowed to ask a follow-up probe in the current module.
   * Hard-capped at MAX_PROBES_PER_MODULE (2).
   */
  canProbe(): boolean {
    return !this._ended && this._probesInCurrentModule < MAX_PROBES_PER_MODULE;
  }

  /**
   * Returns true if the agent is allowed to offer a subtle Directional Nudge in the current module.
   * Hard-capped at MAX_NUDGES_PER_MODULE (1).
   */
  canNudge(): boolean {
    return !this._ended && this._nudgesInCurrentModule < MAX_NUDGES_PER_MODULE;
  }

  /**
   * Explicitly records one follow-up probe in the current module.
   * Returns false if the Probe Cap (2) has already been reached.
   */
  recordProbe(): boolean {
    if (!this.canProbe()) {
      return false;
    }
    this._probesInCurrentModule += 1;
    return true;
  }

  /**
   * Updates last user activity timestamp and clears any pending idle check-in flag.
   */
  recordUserActivity(nowMs: number = Date.now()): void {
    this._lastUserActivityMs = Math.max(this._lastUserActivityMs, nowMs);
    this._idleCheckInSent = false;
  }

  /**
   * Toggles Thinking Pause state. Refreshes activity timestamp so the idle watchdog
   * does not trigger immediately during or after an intentional pause.
   */
  setThinkingPause(active: boolean, nowMs: number = Date.now()): void {
    this._thinkingPauseActive = active;
    this.recordUserActivity(nowMs);
  }

  /**
   * Appends a turn to the transcript with monotonic turnId, relative timestampMs, and activeModuleId.
   * Automatically tracks follow-up probes when the assistant replies after a user utterance
   * within the same module.
   */
  recordTurn(
    role: "user" | "assistant",
    content: string,
    nowMs: number = Date.now(),
    options?: { countAsProbe?: boolean },
  ): Turn | null {
    const trimmed = content.trim();
    if (!trimmed) {
      return null;
    }

    const turn: Turn = {
      turnId: formatTurnId(this._nextTurnSeq++),
      role,
      content: trimmed,
      timestampMs: Math.max(0, nowMs - this.startedAtMs),
      moduleId: this.activeModuleId,
    };

    this._turns.push(turn);

    if (role === "user") {
      this.recordUserActivity(nowMs);
      this._awaitingAssistantFollowUp = true;
    } else if (role === "assistant") {
      const shouldCountProbe = options?.countAsProbe ?? true;
      if (shouldCountProbe && this._awaitingAssistantFollowUp) {
        if (this._probesInCurrentModule < MAX_PROBES_PER_MODULE) {
          this._probesInCurrentModule += 1;
        }
        this._awaitingAssistantFollowUp = false;
      }
    }

    return turn;
  }

  /**
   * Records a Directional Nudge in the current module (max 1 per module).
   * Returns a directive instructing the LLM either to give a brief subtle hint or to move on.
   */
  logNudge(reason: string): LogNudgeResult {
    const cleanReason = reason.trim() || "Candidate stalled on current question";

    if (!this.canNudge()) {
      return {
        allowed: false,
        nudge: null,
        directive:
          "Nudge limit (1 per module) already reached for this module. Do NOT give another hint or explain the answer. Briefly acknowledge their effort and call advance_module (or end_interview if this is the final module).",
      };
    }

    this._nudgesInCurrentModule += 1;
    const latestTurnId =
      this._turns.length > 0 ? this._turns[this._turns.length - 1]!.turnId : "t-000";

    const nudge: LoggedNudge = {
      moduleId: this.activeModuleId,
      turnId: latestTurnId,
      reason: cleanReason,
    };
    this._nudges.push(nudge);

    return {
      allowed: true,
      nudge,
      directive:
        "Nudge logged (1/1 for this module). Offer ONE brief, subtle directional hint to help the candidate unblock their thinking without giving away the answer or lecturing. If they still stall after this, move on via advance_module.",
    };
  }

  /**
   * Advances to the next CompetencyModule, resetting per-module probe/nudge counters
   * and adjusting depth guidance by ±1 notch based on candidateDepth.
   */
  advanceModule(
    summaryNote: string,
    candidateDepth: CandidateDepth = "medium",
  ): AdvanceModuleResult {
    const previousModule = this.currentModule;
    this._lastCandidateDepth = candidateDepth;

    this._moduleSummaries.push({
      moduleId: previousModule.id,
      summaryNote: summaryNote.trim() || "Module completed",
      candidateDepth,
    });

    if (this.isLastModule) {
      return {
        advanced: false,
        completed: true,
        previousModule,
        currentModule: previousModule,
        moduleIndex: this._currentModuleIndex,
        totalModules: this.totalModules,
        directive:
          "All competency modules in the interview plan are now complete. Do NOT ask any new questions. Call end_interview now to deliver a warm closing farewell.",
      };
    }

    this._currentModuleIndex += 1;
    this._probesInCurrentModule = 0;
    this._nudgesInCurrentModule = 0;
    this._awaitingAssistantFollowUp = false;

    return {
      advanced: true,
      completed: false,
      previousModule,
      currentModule: this.currentModule,
      moduleIndex: this._currentModuleIndex,
      totalModules: this.totalModules,
      directive: this.buildModulePromptDirective(candidateDepth),
    };
  }

  /**
   * Marks the session as ended with the first terminal reason recorded.
   */
  markEnded(reason: EndReason): boolean {
    if (this._ended) {
      return false;
    }
    this._ended = true;
    this._endReason = reason;
    return true;
  }

  /**
   * Builds a concise, voice-safe runtime directive for the active CompetencyModule.
   */
  buildModulePromptDirective(depthOverride?: CandidateDepth): string {
    const mod = this.currentModule;
    const moduleNum = this._currentModuleIndex + 1;
    const remainingProbes = Math.max(
      0,
      MAX_PROBES_PER_MODULE - this._probesInCurrentModule,
    );
    const remainingNudges = Math.max(
      0,
      MAX_NUDGES_PER_MODULE - this._nudgesInCurrentModule,
    );
    const depth = depthOverride ?? this._lastCandidateDepth;

    const lines = [
      `ACTIVE MODULE (${moduleNum} of ${this.totalModules}): ${mod.title} [${mod.id}]`,
      `Anchor Question (ask naturally without announcing module numbers): ${mod.anchorQuestion}`,
      `Target Zones: ${mod.targetZones.join(", ")}`,
      `Expected Positive Signals: ${mod.expectedSignals.join("; ")}`,
      `Red Flags to Probe: ${mod.redFlags.join("; ")}`,
      `Suggested Probe Angles: ${mod.probeAngles.join("; ")}`,
      `Remaining Follow-up Probes in this module: ${remainingProbes} of ${MAX_PROBES_PER_MODULE}.`,
      `Remaining Directional Nudges in this module: ${remainingNudges} of ${MAX_NUDGES_PER_MODULE}.`,
      buildDepthGuidance(depth),
    ];

    if (remainingProbes === 0) {
      lines.push(
        this.isLastModule
          ? "PROBE CAP REACHED: Do NOT ask another follow-up question. Call end_interview now."
          : "PROBE CAP REACHED: Do NOT ask another follow-up question. Call advance_module now to move to the next topic.",
      );
    }

    if (this._softWrapUpTriggered) {
      lines.push(
        "TIME WRAP-UP ACTIVE: We are near the end of the session budget. Wrap up this module concisely and call end_interview.",
      );
    }

    return lines.join("\n");
  }

  /**
   * Evaluates pacing and idle watchdog conditions on each 1-second tick.
   */
  evaluateWatchdog(nowMs: number = Date.now()): WatchdogEvaluation {
    const elapsedSec = this.getElapsedSec(nowMs);
    if (this._ended) {
      return {
        elapsedSec,
        shouldTriggerSoftWrapUp: false,
        shouldTriggerHardCutoff: false,
        shouldTriggerIdleCheckIn: false,
        shouldTriggerIdleDisconnect: false,
        shouldSyncTimer: false,
      };
    }

    const { softWrapUpSec, hardCutoffSec } = this.budget;

    let shouldTriggerSoftWrapUp = false;
    if (!this._softWrapUpTriggered && elapsedSec >= softWrapUpSec) {
      this._softWrapUpTriggered = true;
      shouldTriggerSoftWrapUp = true;
    }

    const shouldTriggerHardCutoff = elapsedSec >= hardCutoffSec;

    let shouldTriggerIdleCheckIn = false;
    let shouldTriggerIdleDisconnect = false;

    if (!this._thinkingPauseActive) {
      const idleMs = Math.max(0, nowMs - this._lastUserActivityMs);
      if (idleMs >= IDLE_DISCONNECT_MS) {
        shouldTriggerIdleDisconnect = true;
      } else if (!this._idleCheckInSent && idleMs >= IDLE_CHECKIN_MS) {
        this._idleCheckInSent = true;
        shouldTriggerIdleCheckIn = true;
      }
    }

    const thresholdCrossed =
      shouldTriggerSoftWrapUp || shouldTriggerHardCutoff;
    const intervalElapsed =
      elapsedSec - this._lastTimerSyncSec >= TIMER_SYNC_INTERVAL_SEC;
    const shouldSyncTimer = thresholdCrossed || intervalElapsed;

    if (shouldSyncTimer) {
      this._lastTimerSyncSec = elapsedSec;
    }

    return {
      elapsedSec,
      shouldTriggerSoftWrapUp,
      shouldTriggerHardCutoff,
      shouldTriggerIdleCheckIn,
      shouldTriggerIdleDisconnect,
      shouldSyncTimer,
    };
  }

  /**
   * Produces a validated CheckpointPayload for PATCH /api/internal/attempts/[attemptId]/checkpoint.
   */
  toCheckpointPayload(nowMs: number = Date.now()): CheckpointPayload {
    return {
      transcript: [...this._turns],
      nudges: [...this._nudges],
      durationSec: this.getElapsedSec(nowMs),
      lastCheckpointAt: new Date(nowMs).toISOString(),
    };
  }
}
