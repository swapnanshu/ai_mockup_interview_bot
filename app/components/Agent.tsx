"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ConnectionState, Room, RoomEvent, Track } from "livekit-client";
import { MicOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { DURATION_PRESETS } from "@/constants/tracks";
import type { DurationPreset } from "@/lib/schemas/interview";
import { CallControlsBar } from "@/app/components/CallControlsBar";
import {
  CallProgressHeader,
  type CallHeaderStatus,
} from "@/app/components/CallProgressHeader";

enum CallStatus {
  INACTIVE = "INACTIVE",
  CONNECTING = "CONNECTING",
  ACTIVE = "ACTIVE",
  FINISHING = "FINISHING",
  ERROR = "ERROR",
}

interface CaptionEntry {
  id: string;
  role: "user" | "assistant";
  content: string;
  isFinal: boolean;
}

export interface AgentProps {
  userName: string;
  userId?: string;
  interviewId: string;
  role: string;
  level: string;
  interviewType: string;
  durationPreset?: DurationPreset;
  moduleCount?: number;
  firstModuleTitle?: string;
}

interface ModuleProgressPayload {
  type: "module_progress";
  moduleIndex: number;
  totalModules: number;
  moduleTitle: string;
}

interface TimerSyncPayload {
  type: "timer_sync";
  elapsedSec: number;
  targetDurationSec: number;
  hardCutoffSec: number;
  softWrapUp: boolean;
}

interface ThinkingPauseStatePayload {
  type: "thinking_pause_state";
  active: boolean;
  autoResumed?: boolean;
  maxDurationSec?: number;
}

interface AgentStatePayload {
  type: "agent_state";
  state: string;
}

type InterviewStateEvent =
  | ModuleProgressPayload
  | TimerSyncPayload
  | ThinkingPauseStatePayload
  | AgentStatePayload
  | { type: string };

const STATE_TOPIC = "interview.state";
const CONTROL_TOPIC = "interview.control";
const TRANSCRIPTION_TOPIC = "lk.transcription";
const DEFAULT_THINKING_PAUSE_MAX_SEC = 20;

const Agent = ({
  userName,
  interviewId,
  role,
  level,
  interviewType,
  durationPreset = "quick_drill",
  moduleCount = 3,
  firstModuleTitle = "Opening Topic",
}: AgentProps) => {
  const router = useRouter();
  const roomRef = useRef<Room | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const attemptIdRef = useRef<string | null>(null);
  const navigatedRef = useRef(false);
  const captionsEndRef = useRef<HTMLDivElement | null>(null);

  const presetBudget =
    DURATION_PRESETS[durationPreset] ?? DURATION_PRESETS.quick_drill;

  const [callStatus, setCallStatus] = useState<CallStatus>(CallStatus.INACTIVE);
  const [isReconnecting, setIsReconnecting] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [agentState, setAgentState] = useState<string>("listening");
  const [isMuted, setIsMuted] = useState(false);
  const [thinkingPauseActive, setThinkingPauseActive] = useState(false);
  const [thinkingPauseRemainingSec, setThinkingPauseRemainingSec] = useState(
    DEFAULT_THINKING_PAUSE_MAX_SEC,
  );
  const [captionsExpanded, setCaptionsExpanded] = useState(false);
  const [captions, setCaptions] = useState<CaptionEntry[]>([]);
  const [errorMsg, setErrorMsg] = useState("");

  // Module progress & timer state synced from worker over "interview.state"
  const [moduleIndex, setModuleIndex] = useState(0);
  const [totalModules, setTotalModules] = useState(Math.max(1, moduleCount));
  const [moduleTitle, setModuleTitle] = useState(firstModuleTitle);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [targetDurationSec, setTargetDurationSec] = useState(
    presetBudget.targetDurationSec,
  );
  const [softWrapUp, setSoftWrapUp] = useState(false);

  // Navigate immediately to the attempt feedback page once per session close
  const navigateToFeedback = useCallback(() => {
    if (navigatedRef.current) return;
    navigatedRef.current = true;
    const currentAttemptId = attemptIdRef.current;
    const targetUrl = currentAttemptId
      ? `/interview/${interviewId}/feedback?attemptId=${encodeURIComponent(currentAttemptId)}`
      : `/interview/${interviewId}/feedback`;
    router.push(targetUrl);
  }, [interviewId, router]);

  // Pre-acquire microphone permission on mount to remove startup delay
  useEffect(() => {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      return;
    }

    navigator.mediaDevices
      .getUserMedia({ audio: true, video: false })
      .then((stream) => {
        stream.getTracks().forEach((t) => t.stop());
      })
      .catch(() => {
        console.warn(
          "[Agent] Mic pre-acquisition denied — will retry when starting call.",
        );
      });
  }, []);

  // Local 1s countdown ticker while active (reconciled every 10s by worker timer_sync)
  useEffect(() => {
    if (callStatus !== CallStatus.ACTIVE) return;
    const timer = setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [callStatus]);

  // Visual countdown for Thinking Pause active badge
  useEffect(() => {
    if (!thinkingPauseActive) {
      setThinkingPauseRemainingSec(DEFAULT_THINKING_PAUSE_MAX_SEC);
      return;
    }
    const timer = setInterval(() => {
      setThinkingPauseRemainingSec((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [thinkingPauseActive]);

  // Auto-scroll expanded captions when new lines arrive
  useEffect(() => {
    if (captionsExpanded) {
      captionsEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [captions, captionsExpanded]);

  // Start a new immutable Attempt and connect to LiveKit
  const handleCall = useCallback(async () => {
    setCallStatus(CallStatus.CONNECTING);
    setErrorMsg("");
    setCaptions([]);
    setIsMuted(false);
    setThinkingPauseActive(false);
    setThinkingPauseRemainingSec(DEFAULT_THINKING_PAUSE_MAX_SEC);
    setIsSpeaking(false);
    setIsReconnecting(false);
    setAgentState("listening");
    setModuleIndex(0);
    setTotalModules(Math.max(1, moduleCount));
    setModuleTitle(firstModuleTitle);
    setElapsedSec(0);
    setTargetDurationSec(presetBudget.targetDurationSec);
    setSoftWrapUp(false);
    attemptIdRef.current = null;
    navigatedRef.current = false;

    try {
      // 1. Create a fresh immutable Attempt (ADR 0005 / ADR 0007)
      const attemptResp = await fetch("/api/attempts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ interviewId }),
      });

      if (!attemptResp.ok) {
        const err = await attemptResp
          .json()
          .catch(() => ({ error: "Failed to initialize interview attempt" }));
        throw new Error(err.error ?? `HTTP ${attemptResp.status}`);
      }

      const { attemptId } = (await attemptResp.json()) as {
        attemptId: string;
      };
      attemptIdRef.current = attemptId;

      // 2. Request LiveKit token with lightweight ID-only metadata (canPublishData: true)
      const resp = await fetch("/api/livekit/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          interviewId,
          attemptId,
        }),
      });

      if (!resp.ok) {
        const err = await resp
          .json()
          .catch(() => ({ error: "Token request failed" }));
        throw new Error(err.error ?? `HTTP ${resp.status}`);
      }

      const { token, serverUrl } = (await resp.json()) as {
        token: string;
        serverUrl: string;
      };

      // 3. Build audio-only low-latency LiveKit Room
      const room = new Room({
        adaptiveStream: true,
        dynacast: true,
        audioCaptureDefaults: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        videoCaptureDefaults: {
          resolution: { width: 0, height: 0, frameRate: 0 },
        },
      });
      roomRef.current = room;

      const textDecoder = new TextDecoder();

      // 4. Register LiveKit Agents v1 text stream handler for real-time captions (ADR 0010)
      room.registerTextStreamHandler(
        TRANSCRIPTION_TOPIC,
        async (reader, participantInfo) => {
          const segmentId =
            reader.info.attributes?.["lk.segment_id"] ||
            reader.info.id ||
            `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
          const isFinalAttr =
            reader.info.attributes?.["lk.transcription_final"] === "true";
          const isLocalUser =
            participantInfo.identity === room.localParticipant.identity;
          const speakerRole: "user" | "assistant" = isLocalUser
            ? "user"
            : "assistant";

          let accumulated = "";
          try {
            for await (const chunk of reader) {
              accumulated += chunk;
              const trimmed = accumulated.trim();
              if (!trimmed) continue;

              setCaptions((prev) => {
                const idx = prev.findIndex((c) => c.id === segmentId);
                if (idx >= 0) {
                  const next = [...prev];
                  next[idx] = {
                    ...next[idx]!,
                    content: trimmed,
                    isFinal: isFinalAttr,
                  };
                  return next;
                }
                return [
                  ...prev,
                  {
                    id: segmentId,
                    role: speakerRole,
                    content: trimmed,
                    isFinal: isFinalAttr,
                  },
                ];
              });
            }

            const finalTrimmed = accumulated.trim();
            if (finalTrimmed) {
              setCaptions((prev) => {
                const idx = prev.findIndex((c) => c.id === segmentId);
                if (idx >= 0) {
                  const next = [...prev];
                  next[idx] = {
                    ...next[idx]!,
                    content: finalTrimmed,
                    isFinal: true,
                  };
                  return next;
                }
                return [
                  ...prev,
                  {
                    id: segmentId,
                    role: speakerRole,
                    content: finalTrimmed,
                    isFinal: true,
                  },
                ];
              });
            }
          } catch (err) {
            console.warn("[Agent] Caption stream read interrupted:", err);
          }
        },
      );

      // 5. Room lifecycle & audio events
      room.on(RoomEvent.Connected, () => {
        setCallStatus(CallStatus.ACTIVE);
        setIsReconnecting(false);
      });

      room.on(RoomEvent.Disconnected, () => {
        roomRef.current = null;
        setIsSpeaking(false);
        setThinkingPauseActive(false);
        setCallStatus(CallStatus.FINISHING);
        navigateToFeedback();
      });

      room.on(RoomEvent.TrackSubscribed, (track) => {
        if (track.kind === Track.Kind.Audio && audioRef.current) {
          track.attach(audioRef.current);
        }
      });

      room.on(RoomEvent.ParticipantDisconnected, (participant) => {
        if (!participant.isLocal) {
          setIsSpeaking(false);
          void room.disconnect();
        }
      });

      room.on(RoomEvent.ConnectionStateChanged, (state) => {
        setIsReconnecting(state === ConnectionState.Reconnecting);
      });

      room.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
        setIsSpeaking(speakers.some((p) => !p.isLocal));
      });

      // 6. Worker -> Client state sync over "interview.state"
      room.on(RoomEvent.DataReceived, (payload, _participant, _kind, topic) => {
        if (topic !== STATE_TOPIC) return;
        try {
          const parsed = JSON.parse(
            textDecoder.decode(payload),
          ) as InterviewStateEvent;

          if (parsed.type === "module_progress") {
            const ev = parsed as ModuleProgressPayload;
            setModuleIndex(ev.moduleIndex);
            setTotalModules(Math.max(1, ev.totalModules));
            setModuleTitle(ev.moduleTitle);
          } else if (parsed.type === "timer_sync") {
            const ev = parsed as TimerSyncPayload;
            setElapsedSec(ev.elapsedSec);
            setTargetDurationSec(ev.targetDurationSec);
            setSoftWrapUp(Boolean(ev.softWrapUp));
          } else if (parsed.type === "thinking_pause_state") {
            const ev = parsed as ThinkingPauseStatePayload;
            setThinkingPauseActive(Boolean(ev.active));
            if (ev.active) {
              setThinkingPauseRemainingSec(
                ev.maxDurationSec ?? DEFAULT_THINKING_PAUSE_MAX_SEC,
              );
            }
          } else if (parsed.type === "agent_state") {
            const ev = parsed as AgentStatePayload;
            setAgentState(ev.state);
            if (ev.state === "speaking") {
              setIsSpeaking(true);
            } else if (ev.state === "listening") {
              setIsSpeaking(false);
            }
          }
        } catch {
          // ignore malformed frames
        }
      });

      // 7. Connect and publish microphone
      await room.prepareConnection(serverUrl, token);
      await room.connect(serverUrl, token);
      await room.localParticipant.setMicrophoneEnabled(true);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "An unexpected error occurred.";
      console.error("[Agent] Call error:", err);
      setErrorMsg(msg);
      setCallStatus(CallStatus.ERROR);
      if (roomRef.current) {
        void roomRef.current.disconnect();
        roomRef.current = null;
      }
    }
  }, [
    firstModuleTitle,
    interviewId,
    moduleCount,
    navigateToFeedback,
    presetBudget.targetDurationSec,
  ]);

  // Toggle microphone mute without disconnecting
  const handleToggleMute = useCallback(async () => {
    const room = roomRef.current;
    if (!room) return;
    const nextMuted = !isMuted;
    try {
      await room.localParticipant.setMicrophoneEnabled(!nextMuted);
      setIsMuted(nextMuted);
    } catch (err) {
      console.error("[Agent] Failed to toggle microphone:", err);
    }
  }, [isMuted]);

  // Publish Thinking Pause control signal over "interview.control"
  const handleToggleThinkingPause = useCallback(async () => {
    const room = roomRef.current;
    if (!room) return;
    const nextActive = !thinkingPauseActive;
    setThinkingPauseActive(nextActive);
    if (nextActive) {
      setThinkingPauseRemainingSec(DEFAULT_THINKING_PAUSE_MAX_SEC);
    }

    try {
      const bytes = new TextEncoder().encode(
        JSON.stringify({
          type: "thinking_pause",
          active: nextActive,
        }),
      );
      await room.localParticipant.publishData(bytes, {
        reliable: true,
        topic: CONTROL_TOPIC,
      });
    } catch (err) {
      console.error("[Agent] Failed to send Thinking Pause signal:", err);
      setThinkingPauseActive(!nextActive);
    }
  }, [thinkingPauseActive]);

  // End call manually — navigate immediately to feedback page
  const handleDisconnect = useCallback(async () => {
    const room = roomRef.current;
    roomRef.current = null;
    setCallStatus(CallStatus.FINISHING);
    if (room) {
      try {
        await room.disconnect();
      } catch (err) {
        console.warn("[Agent] Disconnect warning:", err);
      }
    }
    navigateToFeedback();
  }, [navigateToFeedback]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      const room = roomRef.current;
      if (room) {
        try {
          room.unregisterTextStreamHandler(TRANSCRIPTION_TOPIC);
        } catch {
          // ignore if already unregistered
        }
        void room.disconnect();
        roomRef.current = null;
      }
    };
  }, []);

  const headerStatus: CallHeaderStatus = useMemo(() => {
    if (callStatus === CallStatus.CONNECTING) return "connecting";
    if (callStatus !== CallStatus.ACTIVE) return "standby";
    if (isReconnecting) return "reconnecting";
    if (thinkingPauseActive) return "thinking_pause";
    if (isSpeaking || agentState === "speaking") return "speaking";
    return "listening";
  }, [agentState, callStatus, isReconnecting, isSpeaking, thinkingPauseActive]);

  const remainingSec = Math.max(0, targetDurationSec - elapsedSec);
  const latestCaption =
    captions.length > 0 ? captions[captions.length - 1] : null;

  // ── Finishing transition (immediate redirect in flight) ──
  if (callStatus === CallStatus.FINISHING) {
    return (
      <div className="flex flex-col items-center justify-center gap-6 min-h-[360px] animate-fadeIn">
        <div className="relative size-20 blue-gradient rounded-full flex items-center justify-center">
          <Image
            src="/ai-avatar.png"
            alt="AI Interviewer"
            width={48}
            height={42}
            className="object-cover"
          />
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary-200 opacity-20" />
        </div>
        <div className="text-center space-y-1.5">
          <h3>Opening Your Feedback Report…</h3>
          <p className="text-light-400 text-sm max-w-sm">
            Saving your interview session and loading live scoring progress.
          </p>
        </div>
      </div>
    );
  }

  // ── Error state ──
  if (callStatus === CallStatus.ERROR) {
    return (
      <div className="flex flex-col items-center justify-center gap-6 min-h-[300px] animate-fadeIn">
        <div className="size-20 rounded-full bg-destructive-100/10 border border-destructive-100/30 flex items-center justify-center">
          <span className="text-3xl">⚠️</span>
        </div>
        <div className="text-center">
          <h3 className="text-destructive-100 mb-2">Connection Failed</h3>
          <p className="text-light-400 text-sm max-w-sm leading-relaxed">
            {errorMsg}
          </p>
        </div>
        <button
          type="button"
          className="btn-primary"
          onClick={() => {
            setCallStatus(CallStatus.INACTIVE);
            setErrorMsg("");
          }}
        >
          Try Again
        </button>
      </div>
    );
  }

  // ── Main Interview Call View ──
  return (
    <div className="flex flex-col gap-6 w-full">
      {/* Hidden audio element for LiveKit agent playback */}
      <audio ref={audioRef} autoPlay />

      {/* Progress & Timer Header */}
      <CallProgressHeader
        moduleIndex={moduleIndex}
        totalModules={totalModules}
        moduleTitle={moduleTitle}
        remainingSec={remainingSec}
        softWrapUp={softWrapUp}
        status={headerStatus}
        durationLabel={presetBudget.label}
      />

      {/* Avatar cards */}
      <div className="call-view">
        {/* AI Interviewer card */}
        <div className="card-interviewer">
          <div className="avatar">
            <Image
              src="/ai-avatar.png"
              alt="AI Interviewer"
              width={65}
              height={54}
              className="object-cover"
            />
            {isSpeaking && <span className="animate-speak" />}
          </div>
          <h3>AI Interviewer</h3>
          <p className="text-xs text-light-400 capitalize">
            {level} {role} • {interviewType}
          </p>
        </div>

        {/* Candidate card */}
        <div className="card-border">
          <div className="card-content relative">
            <Image
              alt={userName || "Candidate"}
              src="/user-avatar.png"
              width={540}
              height={540}
              className="rounded-full object-cover size-[120px]"
            />
            <h3>{userName || "Candidate"}</h3>

            {callStatus === CallStatus.ACTIVE && (
              <div className="flex items-center gap-2 mt-1">
                {isMuted && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-destructive-100/15 text-destructive-100 border border-destructive-100/30">
                    <MicOff className="size-3" />
                    Muted
                  </span>
                )}
                {thinkingPauseActive && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-500/15 text-amber-300 border border-amber-400/30">
                    Holding floor ({thinkingPauseRemainingSec}s)
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Collapsible Live Captions (subtle single-line by default, ADR 0010) */}
      {callStatus === CallStatus.ACTIVE && (
        <div className="w-full" data-testid="live-captions-container">
          {captionsExpanded ? (
            <div className="rounded-2xl border border-white/10 dark-gradient p-4 max-h-52 overflow-y-auto flex flex-col gap-2.5">
              {captions.length === 0 ? (
                <p className="text-xs text-light-400 text-center py-2">
                  Live captions will appear here as you and the interviewer
                  speak.
                </p>
              ) : (
                captions.map((entry) => (
                  <div
                    key={entry.id}
                    className={cn(
                      "flex flex-col gap-0.5 text-sm leading-relaxed",
                      entry.role === "user" ? "items-end" : "items-start",
                    )}
                  >
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-light-400">
                      {entry.role === "user" ? "You" : "AI Interviewer"}
                    </span>
                    <p
                      className={cn(
                        "rounded-xl px-3 py-2 max-w-[85%]",
                        entry.role === "user"
                          ? "bg-primary-200/15 text-primary-100"
                          : "bg-dark-200 text-white",
                      )}
                    >
                      {entry.content}
                    </p>
                  </div>
                ))
              )}
              <div ref={captionsEndRef} />
            </div>
          ) : (
            latestCaption && (
              <button
                type="button"
                onClick={() => setCaptionsExpanded(true)}
                className="w-full text-left rounded-xl border border-white/10 bg-dark-200/70 hover:bg-dark-200 px-4 py-2.5 transition-colors cursor-pointer"
                title="Click to expand live captions"
              >
                <p className="text-xs text-light-100 truncate">
                  <span className="font-semibold text-primary-200 mr-2">
                    {latestCaption.role === "user" ? "You:" : "Interviewer:"}
                  </span>
                  {latestCaption.content}
                </p>
              </button>
            )
          )}
        </div>
      )}

      {/* Call Start Button OR Active In-Call Controls */}
      {callStatus !== CallStatus.ACTIVE ? (
        <div className="w-full flex flex-col items-center gap-3 mt-1">
          <button
            type="button"
            className="relative btn-call"
            onClick={handleCall}
            disabled={callStatus === CallStatus.CONNECTING}
          >
            <span
              className={cn(
                "absolute animate-ping rounded-full opacity-75",
                callStatus !== CallStatus.CONNECTING && "hidden",
              )}
            />
            <span className="relative">
              {callStatus === CallStatus.CONNECTING
                ? "Connecting…"
                : "Start Interview"}
            </span>
          </button>
          <p className="text-xs text-light-400 text-center max-w-md">
            Natural pauses are supported. Use Thinking Pause anytime during the
            call to hold the floor while organizing your answer.
          </p>
        </div>
      ) : (
        <CallControlsBar
          isMuted={isMuted}
          onToggleMute={() => void handleToggleMute()}
          thinkingPauseActive={thinkingPauseActive}
          thinkingPauseRemainingSec={thinkingPauseRemainingSec}
          onToggleThinkingPause={() => void handleToggleThinkingPause()}
          captionsExpanded={captionsExpanded}
          onToggleCaptions={() => setCaptionsExpanded((prev) => !prev)}
          onEndInterview={() => void handleDisconnect()}
          requireEndConfirmation={moduleIndex < totalModules - 1}
        />
      )}
    </div>
  );
};

export default Agent;
