import { describe, expect, it } from "vitest";
import type { InterviewPlan } from "../apiClient.js";
import {
  DURATION_BUDGETS,
  IDLE_CHECKIN_MS,
  IDLE_DISCONNECT_MS,
  InterviewSessionState,
  MAX_NUDGES_PER_MODULE,
  MAX_PROBES_PER_MODULE,
  buildFallbackPlan,
} from "../sessionState.js";

function createTestPlan(): InterviewPlan {
  return {
    version: 1,
    rubricCalibrationNotes: "Mid-level backend engineering bar.",
    modules: [
      {
        id: "mod-1",
        title: "Caching Architecture",
        anchorQuestion:
          "Tell me about a time you designed or debugged a caching layer in production.",
        targetZones: [
          "Technical & Domain Mastery",
          "Problem Solving & Structured Thinking",
        ],
        expectedSignals: [
          "Cache invalidation strategy",
          "Stampede or thundering herd mitigation",
        ],
        redFlags: ["No awareness of stale data or TTL trade-offs"],
        probeAngles: ["How did you handle cache invalidation on writes?"],
        targetDurationSec: 240,
      },
      {
        id: "mod-2",
        title: "Database Reliability",
        anchorQuestion:
          "How do you approach diagnosing a sudden spike in PostgreSQL query latency?",
        targetZones: [
          "Technical & Domain Mastery",
          "Probing Resilience & Adaptability",
        ],
        expectedSignals: ["EXPLAIN ANALYZE", "Lock contention and index usage"],
        redFlags: ["Blindly adding indexes without checking write impact"],
        probeAngles: ["What if the query plan changed after a table grew?"],
        targetDurationSec: 240,
      },
    ],
  };
}

describe("InterviewSessionState", () => {
  it("enforces Probe Cap = 2 per module via recordProbe and turn tracking", () => {
    const startMs = 1_000_000;
    const state = new InterviewSessionState({
      plan: createTestPlan(),
      durationPreset: "quick_drill",
      startedAtMs: startMs,
    });

    expect(MAX_PROBES_PER_MODULE).toBe(2);
    expect(state.canProbe()).toBe(true);
    expect(state.probesInCurrentModule).toBe(0);

    // Anchor question spoken before any user answer does NOT count as a probe
    state.recordTurn(
      "assistant",
      "Tell me about a caching layer you built.",
      startMs + 1_000,
    );
    expect(state.probesInCurrentModule).toBe(0);
    expect(state.canProbe()).toBe(true);

    // User answers anchor → assistant asks Probe 1
    state.recordTurn("user", "We used Redis in front of Postgres.", startMs + 5_000);
    state.recordTurn(
      "assistant",
      "How did you handle cache invalidation?",
      startMs + 7_000,
    );
    expect(state.probesInCurrentModule).toBe(1);
    expect(state.canProbe()).toBe(true);

    // System check-in with countAsProbe=false should not consume a probe
    state.recordTurn("user", "We used write-through.", startMs + 12_000);
    state.recordTurn("assistant", "Are you still there?", startMs + 13_000, {
      countAsProbe: false,
    });
    expect(state.probesInCurrentModule).toBe(1);

    // Assistant asks Probe 2 → Probe Cap reached
    state.recordTurn(
      "assistant",
      "What happened during a cache stampede?",
      startMs + 15_000,
    );
    expect(state.probesInCurrentModule).toBe(2);
    expect(state.canProbe()).toBe(false);
    expect(state.recordProbe()).toBe(false);
    expect(state.buildModulePromptDirective()).toContain("PROBE CAP REACHED");
  });

  it("enforces Nudge Cap = 1 per module and resets counters on module advance", () => {
    const startMs = 2_000_000;
    const state = new InterviewSessionState({
      plan: createTestPlan(),
      durationPreset: "quick_drill",
      startedAtMs: startMs,
    });

    expect(MAX_NUDGES_PER_MODULE).toBe(1);
    state.recordTurn("user", "Hmm, I am not sure where to start.", startMs + 3_000);

    const first = state.logNudge("Candidate stalled on cache invalidation");
    expect(first.allowed).toBe(true);
    expect(first.nudge).toEqual({
      moduleId: "mod-1",
      turnId: "t-001",
      reason: "Candidate stalled on cache invalidation",
    });
    expect(state.canNudge()).toBe(false);
    expect(state.nudges).toHaveLength(1);

    const second = state.logNudge("Still stuck");
    expect(second.allowed).toBe(false);
    expect(second.nudge).toBeNull();
    expect(second.directive).toContain("Nudge limit");
    expect(state.nudges).toHaveLength(1);

    // Exhaust probes too, then advance module → both caps reset
    state.recordProbe();
    state.recordProbe();
    expect(state.canProbe()).toBe(false);

    const adv = state.advanceModule("Needed a hint on TTLs", "low");
    expect(adv.advanced).toBe(true);
    expect(adv.completed).toBe(false);
    expect(state.currentModuleIndex).toBe(1);
    expect(state.activeModuleId).toBe("mod-2");
    expect(state.probesInCurrentModule).toBe(0);
    expect(state.nudgesInCurrentModule).toBe(0);
    expect(state.canProbe()).toBe(true);
    expect(state.canNudge()).toBe(true);
    expect(adv.directive).toContain("Depth adjustment (-1 notch)");
  });

  it("tags turns with monotonic turnId, relative timestampMs, and active moduleId", () => {
    const startMs = 5_000_000;
    const state = new InterviewSessionState({
      plan: createTestPlan(),
      durationPreset: "quick_drill",
      startedAtMs: startMs,
    });

    // Empty/whitespace turns are ignored
    expect(state.recordTurn("user", "   ", startMs + 500)).toBeNull();

    const t1 = state.recordTurn("assistant", "Anchor 1", startMs + 1_000);
    const t2 = state.recordTurn("user", "Answer 1", startMs + 6_500);

    state.advanceModule("Strong explanation", "high");
    const t3 = state.recordTurn("assistant", "Anchor 2", startMs + 10_000);
    const t4 = state.recordTurn("user", "Answer 2", startMs + 15_250);

    expect(t1).toEqual({
      turnId: "t-001",
      role: "assistant",
      content: "Anchor 1",
      timestampMs: 1_000,
      moduleId: "mod-1",
    });
    expect(t2).toEqual({
      turnId: "t-002",
      role: "user",
      content: "Answer 1",
      timestampMs: 6_500,
      moduleId: "mod-1",
    });
    expect(t3).toEqual({
      turnId: "t-003",
      role: "assistant",
      content: "Anchor 2",
      timestampMs: 10_000,
      moduleId: "mod-2",
    });
    expect(t4).toEqual({
      turnId: "t-004",
      role: "user",
      content: "Answer 2",
      timestampMs: 15_250,
      moduleId: "mod-2",
    });

    const checkpoint = state.toCheckpointPayload(startMs + 20_000);
    expect(checkpoint.transcript).toHaveLength(4);
    expect(checkpoint.durationSec).toBe(20);
    expect(checkpoint.lastCheckpointAt).toBe(
      new Date(startMs + 20_000).toISOString(),
    );
  });

  it("signals plan completion when advancing from the final module", () => {
    const state = new InterviewSessionState({
      plan: createTestPlan(),
      durationPreset: "quick_drill",
    });

    const step1 = state.advanceModule("Good depth", "high");
    expect(step1.advanced).toBe(true);
    expect(step1.completed).toBe(false);
    expect(step1.directive).toContain("Depth adjustment (+1 notch)");
    expect(state.isLastModule).toBe(true);

    const step2 = state.advanceModule("Solid debugging", "medium");
    expect(step2.advanced).toBe(false);
    expect(step2.completed).toBe(true);
    expect(step2.directive).toContain("end_interview");
    expect(state.moduleSummaries).toHaveLength(2);
  });

  it("evaluates Quick Drill soft wrap-up (7:00), hard cutoff (9:30), and idle disconnect (30s/45s)", () => {
    const startMs = 10_000_000;
    const state = new InterviewSessionState({
      plan: createTestPlan(),
      durationPreset: "quick_drill",
      startedAtMs: startMs,
    });

    // At 30s with no user activity → idle check-in triggers once
    const at30s = state.evaluateWatchdog(startMs + IDLE_CHECKIN_MS);
    expect(at30s.shouldTriggerIdleCheckIn).toBe(true);
    expect(at30s.shouldTriggerIdleDisconnect).toBe(false);

    // At 31s still silent → check-in does NOT re-fire
    const at31s = state.evaluateWatchdog(startMs + IDLE_CHECKIN_MS + 1_000);
    expect(at31s.shouldTriggerIdleCheckIn).toBe(false);
    expect(at31s.shouldTriggerIdleDisconnect).toBe(false);

    // At 45s silent → idle disconnect triggers
    const at45s = state.evaluateWatchdog(startMs + IDLE_DISCONNECT_MS);
    expect(at45s.shouldTriggerIdleDisconnect).toBe(true);

    // User speaks → idle timer resets
    state.recordUserActivity(startMs + 46_000);
    const afterActivity = state.evaluateWatchdog(startMs + 50_000);
    expect(afterActivity.shouldTriggerIdleCheckIn).toBe(false);
    expect(afterActivity.shouldTriggerIdleDisconnect).toBe(false);

    // Thinking Pause suppresses idle timeout even past 45s
    state.setThinkingPause(true, startMs + 50_000);
    const duringThinkingPause = state.evaluateWatchdog(
      startMs + 50_000 + IDLE_DISCONNECT_MS + 10_000,
    );
    expect(duringThinkingPause.shouldTriggerIdleCheckIn).toBe(false);
    expect(duringThinkingPause.shouldTriggerIdleDisconnect).toBe(false);
    state.setThinkingPause(false, startMs + 110_000);

    // Soft wrap-up at 7:00 (420s)
    state.recordUserActivity(
      startMs + DURATION_BUDGETS.quick_drill.softWrapUpSec * 1_000,
    );
    const atSoft = state.evaluateWatchdog(
      startMs + DURATION_BUDGETS.quick_drill.softWrapUpSec * 1_000,
    );
    expect(atSoft.shouldTriggerSoftWrapUp).toBe(true);
    expect(atSoft.shouldTriggerHardCutoff).toBe(false);
    expect(atSoft.shouldSyncTimer).toBe(true);

    // Hard cutoff at 9:30 (570s)
    state.recordUserActivity(
      startMs + DURATION_BUDGETS.quick_drill.hardCutoffSec * 1_000,
    );
    const atHard = state.evaluateWatchdog(
      startMs + DURATION_BUDGETS.quick_drill.hardCutoffSec * 1_000,
    );
    expect(atHard.shouldTriggerSoftWrapUp).toBe(false);
    expect(atHard.shouldTriggerHardCutoff).toBe(true);
    expect(atHard.shouldSyncTimer).toBe(true);

    // markEnded is idempotent and preserves first endReason
    expect(state.markEnded("hard_cutoff")).toBe(true);
    expect(state.markEnded("disconnected")).toBe(false);
    expect(state.endReason).toBe("hard_cutoff");
  });

  it("uses Full Mock duration budgets (13:30 soft / 16:30 hard) and supports buildFallbackPlan", () => {
    const plan = buildFallbackPlan(
      ["Question A", "Question B", "Question C", "Question D"],
      "full_mock",
    );
    expect(plan.modules).toHaveLength(4);
    expect(plan.modules[0]!.id).toBe("mod-1");

    const startMs = 20_000_000;
    const state = new InterviewSessionState({
      plan,
      durationPreset: "full_mock",
      startedAtMs: startMs,
    });

    expect(state.budget.softWrapUpSec).toBe(810);
    expect(state.budget.hardCutoffSec).toBe(990);

    state.recordUserActivity(startMs + 810_000);
    expect(state.evaluateWatchdog(startMs + 810_000).shouldTriggerSoftWrapUp).toBe(
      true,
    );

    state.recordUserActivity(startMs + 990_000);
    expect(state.evaluateWatchdog(startMs + 990_000).shouldTriggerHardCutoff).toBe(
      true,
    );
  });
});
