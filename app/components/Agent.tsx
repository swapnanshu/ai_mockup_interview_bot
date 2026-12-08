"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ConnectionState, Room, RoomEvent, Track } from "livekit-client";
import { AlertTriangle, MicOff } from "lucide-react";

import { cn } from "@/lib/utils";
import { DURATION_PRESETS } from "@/constants/tracks";
import type { DurationPreset } from "@/lib/schemas/interview";
import { ApiFetchError, apiFetch } from "@/lib/http/apiFetch";
import {
  type FriendlyError,
  toFriendlyError,
} from "@/lib/errors/userFriendlyError";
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
  moduleTitles?: string[];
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
  moduleTitles = [],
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
    DEFAULT_THINKING_PAUSE_MAX_SEC
  );
  const [captionsExpanded, setCaptionsExpanded] = useState(false);
  const [captions, setCaptions] = useState<CaptionEntry[]>([]);
  const [friendlyError, setFriendlyError] = useState<FriendlyError | null>(null);

  // Module progress & timer state synced from worker over "interview.state"
  const [moduleIndex, setModuleIndex] = useState(0);
  const [totalModules, setTotalModules] = useState(Math.max(1, moduleCount));
  const [moduleTitle, setModuleTitle] = useState(firstModuleTitle);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [targetDurationSec, setTargetDurationSec] = useState(
    presetBudget.targetDurationSec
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
    setFriendlyError(null);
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
      const { attemptId } = await apiFetch<{ attemptId: string }>(
        "/api/attempts",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ interviewId }),
          context: "voice",
        }
      );
      attemptIdRef.current = attemptId;

      // 2. Request LiveKit token with lightweight ID-only metadata (canPublishData: true)
      const { token, serverUrl } = await apiFetch<{
        token: string;
        serverUrl: string;
      }>("/api/livekit/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          interviewId,
          attemptId,
        }),
        context: "voice",
      });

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
        }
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
            textDecoder.decode(payload)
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
                ev.maxDurationSec ?? DEFAULT_THINKING_PAUSE_MAX_SEC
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
      console.error("[Agent] Call error:", err);

      if (err instanceof ApiFetchError && err.status === 401) {
        return;
      }

      const mapped =
        err instanceof ApiFetchError
          ? err.friendly
          : toFriendlyError(err, "voice");
      setFriendlyError(mapped);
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
        })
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
      <div
        role="status"
        aria-live="polite"
        className="flex flex-col items-center justify-center gap-6 min-h-[320px] animate-fadeIn"
      >
        <div className="relative size-20 blue-gradient rounded-full flex items-center justify-center">
          <Image
            src="/ai-avatar.png"
            alt=""
            width={48}
            height={42}
            className="object-cover"
            aria-hidden="true"
          />
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary-200 opacity-20" />
        </div>
        <div className="text-center space-y-1.5">
          <h2 className="text-xl font-semibold text-white">
            Opening Your Feedback Report…
          </h2>
          <p className="text-light-400 text-sm max-w-sm">
            Saving your interview session and loading live scoring progress.
          </p>
        </div>
      </div>
    );
  }

  // ── Structured Recovery Error State ──
  if (callStatus === CallStatus.ERROR) {
    const err = friendlyError ?? toFriendlyError(500, "voice");
    return (
      <div
        role="alert"
        className="w-full max-w-lg mx-auto rounded-2xl border border-destructive-100/30 dark-gradient p-6 sm:p-8 flex flex-col items-center text-center gap-5 animate-fadeIn"
      >
        <div
          className="size-16 rounded-2xl bg-destructive-100/15 border border-destructive-100/30 flex items-center justify-center text-destructive-100"
          aria-hidden="true"
        >
          <AlertTriangle className="size-7" />
        </div>
        <div className="space-y-2">
          <h2 className="text-xl font-semibold text-white">{err.title}</h2>
          <p className="text-light-400 text-sm leading-relaxed">{err.message}</p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          {err.referenceCode === "ERR_UNAUTHORIZED" ? (
            <Link
              href={`/sign-in?reason=session_expired&next=${encodeURIComponent(
                `/interview/${interviewId}`
              )}`}
              className="btn-primary inline-flex items-center justify-center"
            >
              Sign In Again
            </Link>
          ) : (
            <button
              type="button"
              className="btn-primary min-h-11"
              onClick={() => {
                setCallStatus(CallStatus.INACTIVE);
                setFriendlyError(null);
              }}
            >
              {err.actionLabel || "Try Again"}
            </button>
          )}
          <Link
            href="/"
            className="btn-secondary min-h-11 border border-light-800 inline-flex items-center justify-center"
          >
            Back to Dashboard
          </Link>
        </div>
        {err.referenceCode && (
          <p className="text-xs text-light-600 font-mono">
            Reference: {err.referenceCode}
          </p>
        )}
      </div>
    );
  }

  // ── Main Interview Call View ──
  return (
    <div className="flex flex-col gap-4 sm:gap-5 w-full">
      {/* Hidden audio element for LiveKit agent playback */}
      <audio ref={audioRef} autoPlay />

      {/* Progress & Timer Header (always mounted in compact strip to prevent layout shift) */}
      <CallProgressHeader
        moduleIndex={moduleIndex}
        totalModules={totalModules}
        moduleTitle={moduleTitle}
        remainingSec={remainingSec}
        softWrapUp={softWrapUp}
        status={headerStatus}
        durationLabel={presetBudget.label}
      />

      {/* Avatar cards — hero stage immediately above the fold */}
      <div className="call-view !items-stretch gap-3 sm:gap-5">
        {/* AI Interviewer card */}
        <div className="card-interviewer !h-auto !p-3.5 sm:!p-5 min-h-[144px] sm:min-h-[210px] lg:min-h-[225px]">
          <div className="avatar !size-[68px] sm:!size-[96px]">
            <Image
              src="/ai-avatar.png"
              alt="AI Interviewer"
              width={44}
              height={38}
              className="object-cover sm:w-[52px] sm:h-[44px]"
            />
            {isSpeaking && <span className="animate-speak" />}
          </div>
          <h2 className="text-base sm:text-lg font-semibold text-primary-100 mt-1.5 sm:mt-2 text-center">
            AI Interviewer
          </h2>
          <p className="text-xs text-light-400 capitalize text-center">
            {level} {role} • {interviewType}
          </p>
        </div>

        {/* Desktop/Tablet Candidate card (md+) */}
        <div className="card-border !h-auto min-h-[210px] lg:min-h-[225px] md:flex md:flex-col">
          <div className="card-content !p-4 sm:!p-5 relative flex-1 w-full">
            <Image
              alt={userName || "Candidate"}
              src="/user-avatar.png"
              width={96}
              height={96}
              className="rounded-full object-cover size-[96px] ring-2 ring-primary-200/20"
            />
            <h2 className="text-base sm:text-lg font-semibold text-primary-100 mt-2 text-center">
              {userName || "Candidate"}
            </h2>
            <p className="text-xs text-light-400 text-center">Candidate</p>

            {callStatus === CallStatus.ACTIVE && (
              <div
                aria-live="polite"
                className="flex flex-wrap items-center justify-center gap-2 mt-1"
              >
                {isMuted && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-destructive-100/15 text-destructive-100 border border-destructive-100/30">
                    <MicOff className="size-3" aria-hidden="true" />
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

      {/* Compact Mobile Candidate Status Bar (< md) so Muted / Thinking Pause never vanish */}
      <div
        aria-live="polite"
        className="md:hidden flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-light-800 bg-dark-200/70 px-4 py-2.5"
        data-testid="mobile-candidate-bar"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Image
            alt={userName || "Candidate"}
            src="/user-avatar.png"
            width={32}
            height={32}
            className="rounded-full object-cover size-8 shrink-0"
          />
          <span className="text-sm font-medium text-white truncate">
            {userName || "Candidate"}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {callStatus === CallStatus.ACTIVE ? (
            <>
              {isMuted && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-destructive-100/15 text-destructive-100 border border-destructive-100/30">
                  <MicOff className="size-3" aria-hidden="true" />
                  Muted
                </span>
              )}
              {thinkingPauseActive && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-500/15 text-amber-300 border border-amber-400/30">
                  Holding floor ({thinkingPauseRemainingSec}s)
                </span>
              )}
              {!isMuted && !thinkingPauseActive && (
                <span className="text-xs text-emerald-300 font-medium">
                  Mic Live
                </span>
              )}
            </>
          ) : (
            <span className="text-xs text-light-400">Candidate</span>
          )}
        </div>
      </div>

      {/* Collapsible Live Captions (subtle single-line by default, ADR 0010) */}
      {callStatus === CallStatus.ACTIVE && (
        <div
          className="w-full"
          aria-live="polite"
          data-testid="live-captions-container"
        >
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
                      entry.role === "user" ? "items-end" : "items-start"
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
                          : "bg-dark-200 text-white"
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

      {/* Primary CTA (Start Interview) OR Active In-Call Controls */}
      {callStatus !== CallStatus.ACTIVE ? (
        <div className="w-full flex flex-col items-center gap-2.5 pt-2 sm:pt-3">
          <button
            type="button"
            className="relative btn-call min-h-11 px-8"
            onClick={handleCall}
            disabled={callStatus === CallStatus.CONNECTING}
          >
            <span
              className={cn(
                "absolute animate-ping rounded-full opacity-75",
                callStatus !== CallStatus.CONNECTING && "hidden"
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
