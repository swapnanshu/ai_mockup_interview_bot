"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ConnectionState, Room, RoomEvent, Track } from "livekit-client";
import {
  AlertTriangle,
  Check,
  Clock,
  Mic,
  MicOff,
  PauseCircle,
  PhoneOff,
  PlayCircle,
  Sparkles,
  UserRound,
  X,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { DURATION_PRESETS } from "@/constants/tracks";
import type { DurationPreset } from "@/lib/schemas/interview";
import { ApiFetchError, apiFetch } from "@/lib/http/apiFetch";
import {
  type FriendlyError,
  toFriendlyError,
} from "@/lib/errors/userFriendlyError";
import { VoiceVisualizerOrb } from "@/app/components/VoiceVisualizerOrb";
import { CandidateMicMeter } from "@/app/components/CandidateMicMeter";
import {
  LiveTranscriptPanel,
  type LiveTranscriptEntry,
} from "@/app/components/LiveTranscriptPanel";
import { usePwa } from "@/app/components/PwaProvider";

enum CallStatus {
  INACTIVE = "INACTIVE",
  CONNECTING = "CONNECTING",
  ACTIVE = "ACTIVE",
  FINISHING = "FINISHING",
  ERROR = "ERROR",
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

interface AudioDeviceOption {
  deviceId: string;
  label: string;
}

const STATE_TOPIC = "interview.state";
const CONTROL_TOPIC = "interview.control";
const TRANSCRIPTION_TOPIC = "lk.transcription";
const DEFAULT_THINKING_PAUSE_MAX_SEC = 20;

function formatTimer(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function getInitials(name: string): string {
  const source = (name || "Candidate").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "C";
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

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
  const { setVoiceCallActive } = usePwa();
  const roomRef = useRef<Room | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const attemptIdRef = useRef<string | null>(null);
  const navigatedRef = useRef(false);
  const elapsedRef = useRef(0);

  // Web Audio meter refs (for live LED meter during Mic Test or active call)
  const meterStreamRef = useRef<MediaStream | null>(null);
  const meterCtxRef = useRef<AudioContext | null>(null);
  const meterRafRef = useRef<number | null>(null);
  const audioMenuRef = useRef<HTMLDivElement | null>(null);
  const keepGoingBtnRef = useRef<HTMLButtonElement | null>(null);
  const endBtnRef = useRef<HTMLButtonElement | null>(null);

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
  const [transcriptExpanded, setTranscriptExpanded] = useState(true);
  const [captions, setCaptions] = useState<LiveTranscriptEntry[]>([]);
  const [friendlyError, setFriendlyError] = useState<FriendlyError | null>(null);
  const [confirmingEnd, setConfirmingEnd] = useState(false);

  // Audio Settings / Mic Test popover state
  const [audioSettingsOpen, setAudioSettingsOpen] = useState(false);
  const [isTestingMic, setIsTestingMic] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [micDevices, setMicDevices] = useState<AudioDeviceOption[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState("");
  const [micTestError, setMicTestError] = useState<string | null>(null);

  // Module progress & timer state synced from worker over "interview.state"
  const [moduleIndex, setModuleIndex] = useState(0);
  const [totalModules, setTotalModules] = useState(Math.max(1, moduleCount));
  const [moduleTitle, setModuleTitle] = useState(firstModuleTitle);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [targetDurationSec, setTargetDurationSec] = useState(
    presetBudget.targetDurationSec
  );
  const [softWrapUp, setSoftWrapUp] = useState(false);

  useEffect(() => {
    elapsedRef.current = elapsedSec;
  }, [elapsedSec]);

  // Defer automatic Service Worker activation while a live voice interview is active
  useEffect(() => {
    const active =
      callStatus === CallStatus.CONNECTING || callStatus === CallStatus.ACTIVE;
    setVoiceCallActive(active);
    return () => {
      setVoiceCallActive(false);
    };
  }, [callStatus, setVoiceCallActive]);

  const stopMicMeter = useCallback(() => {
    if (meterRafRef.current !== null) {
      cancelAnimationFrame(meterRafRef.current);
      meterRafRef.current = null;
    }
    if (meterStreamRef.current) {
      meterStreamRef.current.getTracks().forEach((t) => t.stop());
      meterStreamRef.current = null;
    }
    if (meterCtxRef.current) {
      void meterCtxRef.current.close().catch(() => {});
      meterCtxRef.current = null;
    }
    setMicLevel(0);
    setIsTestingMic(false);
  }, []);

  const startMicMeter = useCallback(
    async (deviceIdOverride?: string) => {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        setMicTestError("Microphone access is not supported in this browser.");
        return;
      }

      stopMicMeter();
      setMicTestError(null);

      try {
        const targetId = deviceIdOverride ?? selectedDeviceId;
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: targetId ? { deviceId: { exact: targetId } } : true,
          video: false,
        });
        meterStreamRef.current = stream;

        if (navigator.mediaDevices.enumerateDevices) {
          const all = await navigator.mediaDevices.enumerateDevices();
          const inputs = all
            .filter((d) => d.kind === "audioinput")
            .map((d, i) => ({
              deviceId: d.deviceId,
              label: d.label || `Microphone ${i + 1}`,
            }));
          setMicDevices(inputs);

          const activeTrackId =
            stream.getAudioTracks()[0]?.getSettings().deviceId ?? "";
          if (activeTrackId) {
            setSelectedDeviceId(activeTrackId);
          }
        }

        const AudioContextCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;

        if (AudioContextCtor) {
          const ctx = new AudioContextCtor();
          meterCtxRef.current = ctx;
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          source.connect(analyser);

          const dataArray = new Uint8Array(analyser.fftSize);
          const tick = () => {
            analyser.getByteTimeDomainData(dataArray);
            let sumSq = 0;
            for (let i = 0; i < dataArray.length; i += 1) {
              const norm = (dataArray[i] - 128) / 128;
              sumSq += norm * norm;
            }
            const rms = Math.sqrt(sumSq / dataArray.length);
            setMicLevel(Math.min(100, Math.round(rms * 320)));
            meterRafRef.current = requestAnimationFrame(tick);
          };
          meterRafRef.current = requestAnimationFrame(tick);
        }

        setIsTestingMic(true);
      } catch (err) {
        stopMicMeter();
        setMicTestError(toFriendlyError(err, "media").message);
      }
    },
    [selectedDeviceId, stopMicMeter]
  );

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

  // Local 1s countdown ticker while active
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

  // Close Audio Settings popover on outside click or Escape
  useEffect(() => {
    if (!audioSettingsOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        audioMenuRef.current &&
        !audioMenuRef.current.contains(e.target as Node)
      ) {
        setAudioSettingsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAudioSettingsOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [audioSettingsOpen]);

  // Focus & Escape handling for inline end confirmation dialog
  useEffect(() => {
    if (!confirmingEnd) return;
    keepGoingBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setConfirmingEnd(false);
        endBtnRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirmingEnd]);

  // Start a new immutable Attempt and connect to LiveKit
  const handleCall = useCallback(async () => {
    stopMicMeter();
    setAudioSettingsOpen(false);
    setConfirmingEnd(false);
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

      const { token, serverUrl } = await apiFetch<{
        token: string;
        serverUrl: string;
      }>("/api/livekit/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ interviewId, attemptId }),
        context: "voice",
      });

      const room = new Room({
        adaptiveStream: true,
        dynacast: true,
        audioCaptureDefaults: {
          deviceId: selectedDeviceId || undefined,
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
          const tsLabel = formatTimer(elapsedRef.current);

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
                    timestampLabel: tsLabel,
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
                    timestampLabel: tsLabel,
                  },
                ];
              });
            }
          } catch (err) {
            console.warn("[Agent] Caption stream read interrupted:", err);
          }
        }
      );

      room.on(RoomEvent.Connected, () => {
        setCallStatus(CallStatus.ACTIVE);
        setIsReconnecting(false);
      });

      room.on(RoomEvent.Disconnected, () => {
        roomRef.current = null;
        stopMicMeter();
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
        const localSpeaker = speakers.find((p) => p.isLocal);
        if (localSpeaker) {
          setMicLevel(Math.min(100, Math.round((localSpeaker.audioLevel ?? 0.35) * 140)));
        } else {
          setMicLevel(8);
        }
      });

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
    selectedDeviceId,
    stopMicMeter,
  ]);

  const handleToggleMute = useCallback(async () => {
    const room = roomRef.current;
    if (!room) return;
    const nextMuted = !isMuted;
    try {
      await room.localParticipant.setMicrophoneEnabled(!nextMuted);
      setIsMuted(nextMuted);
      if (nextMuted) setMicLevel(0);
    } catch (err) {
      console.error("[Agent] Failed to toggle microphone:", err);
    }
  }, [isMuted]);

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

  // Spacebar shortcut for Thinking Pause during an active call
  useEffect(() => {
    if (callStatus !== CallStatus.ACTIVE) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "Space") return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "BUTTON" || tag === "SELECT") {
        return;
      }
      e.preventDefault();
      void handleToggleThinkingPause();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [callStatus, handleToggleThinkingPause]);

  const handleDisconnect = useCallback(async () => {
    const room = roomRef.current;
    roomRef.current = null;
    stopMicMeter();
    setCallStatus(CallStatus.FINISHING);
    if (room) {
      try {
        await room.disconnect();
      } catch (err) {
        console.warn("[Agent] Disconnect warning:", err);
      }
    }
    navigateToFeedback();
  }, [navigateToFeedback, stopMicMeter]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopMicMeter();
      const room = roomRef.current;
      if (room) {
        try {
          room.unregisterTextStreamHandler(TRANSCRIPTION_TOPIC);
        } catch {
          // ignore
        }
        void room.disconnect();
        roomRef.current = null;
      }
    };
  }, [stopMicMeter]);

  const aiStatusLabel = useMemo(() => {
    if (callStatus === CallStatus.CONNECTING) return "CONNECTING";
    if (callStatus !== CallStatus.ACTIVE) return "READY";
    if (isReconnecting) return "RECONNECTING";
    if (thinkingPauseActive) return "PAUSED";
    if (isSpeaking || agentState === "speaking") return "SPEAKING";
    return "LISTENING";
  }, [agentState, callStatus, isReconnecting, isSpeaking, thinkingPauseActive]);

  const remainingSec = Math.max(0, targetDurationSec - elapsedSec);
  const safeTotal = Math.max(1, totalModules);
  const displayModuleIdx = Math.min(Math.max(1, moduleIndex + 1), safeTotal);
  const activeDeviceLabel =
    micDevices.find((d) => d.deviceId === selectedDeviceId)?.label ?? "Default";
  const requireEndConfirmation = moduleIndex < totalModules - 1;
  const candidateInitials = useMemo(
    () => getInitials(userName || "Candidate"),
    [userName]
  );

  // ── Finishing transition ──
  if (callStatus === CallStatus.FINISHING) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex flex-col items-center justify-center gap-6 min-h-[340px] animate-fadeIn"
      >
        <VoiceVisualizerOrb isSpeaking={false} isConnecting compact />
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

  // ── Responsive 3-Breakpoint Live Call Workspace ──
  return (
    <div className="w-full workspace-grid-bg rounded-3xl p-1 sm:p-2">
      <audio ref={audioRef} autoPlay />

      {/* Desktop/Laptop: 2-column (Workspace + Right Transcript Sidebar) | Tablet & Mobile: Single-column stack */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_330px] gap-4 items-stretch">
        {/* LEFT COLUMN: LIVE CALL WORKSPACE */}
        <div className="flex flex-col gap-3.5 min-w-0">
          {/* Workspace Section Label + Inline Module Progress & Timer */}
          <div
            className="flex flex-wrap items-center justify-between gap-2 px-1"
            data-testid="call-progress-header"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={cn(
                  "size-2 rounded-full shrink-0",
                  callStatus === CallStatus.ACTIVE
                    ? "bg-emerald-400 animate-pulse"
                    : "bg-emerald-400/80"
                )}
                aria-hidden="true"
              />
              <span className="text-xs font-semibold uppercase tracking-wider text-light-100">
                Live Call Workspace
              </span>
              <span className="hidden sm:inline text-xs text-light-400 truncate">
                · Module {displayModuleIdx}/{safeTotal}: {moduleTitle}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div
                role="progressbar"
                aria-valuenow={displayModuleIdx}
                aria-valuemin={1}
                aria-valuemax={safeTotal}
                aria-label={`Interview module progress: module ${displayModuleIdx} of ${safeTotal}`}
                className="hidden sm:block w-16 h-1.5 rounded-full bg-white/10 overflow-hidden"
              >
                <div
                  className="h-full rounded-full bg-primary-200 transition-all duration-500"
                  style={{
                    width: `${Math.round((displayModuleIdx / safeTotal) * 100)}%`,
                  }}
                />
              </div>

              <span
                data-testid="call-timer"
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-xs font-semibold",
                  softWrapUp
                    ? "border-amber-400/40 bg-amber-500/15 text-amber-300"
                    : "border-white/10 bg-dark-200/80 text-light-100"
                )}
              >
                <Clock className="size-3 shrink-0" aria-hidden="true" />
                {formatTimer(remainingSec)}
              </span>
            </div>
          </div>

          {/* DUAL CARDS (Desktop & Tablet: 2-col side-by-side | Mobile: stacked 1-col) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4 items-stretch">
            {/* 1. AI INTERVIEWER CARD */}
            <section
              aria-label="AI Interviewer"
              className="relative rounded-2xl border border-violet-400/35 bg-gradient-to-b from-[#17162e] via-[#10121f] to-[#0b0d14] p-4 sm:p-5 flex flex-col justify-between gap-3 shadow-[0_0_28px_rgba(129,140,248,0.08)]"
            >
              {/* Top Pill Row */}
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-300/90 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#141226]">
                  <Sparkles className="size-3" aria-hidden="true" />
                  AI Interviewer
                </span>

                <span
                  role="status"
                  aria-live="polite"
                  data-testid="call-status-pill"
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider",
                    aiStatusLabel === "SPEAKING"
                      ? "border-violet-400/50 bg-violet-500/15 text-violet-200"
                      : aiStatusLabel === "PAUSED" || aiStatusLabel === "RECONNECTING"
                        ? "border-amber-400/40 bg-amber-500/15 text-amber-300"
                        : "border-emerald-400/40 bg-emerald-500/15 text-emerald-300"
                  )}
                >
                  <span
                    className={cn(
                      "size-1.5 rounded-full",
                      aiStatusLabel === "SPEAKING"
                        ? "bg-violet-300 animate-ping"
                        : aiStatusLabel === "PAUSED"
                          ? "bg-amber-300 animate-pulse"
                          : "bg-emerald-400 animate-pulse"
                    )}
                    aria-hidden="true"
                  />
                  {aiStatusLabel}
                </span>
              </div>

              {/* Center Plasma Orb + Bidirectional Waveform */}
              <VoiceVisualizerOrb
                isSpeaking={isSpeaking || agentState === "speaking"}
                isConnecting={callStatus === CallStatus.CONNECTING}
              />

              {/* Bottom Identity & Calibration Meta */}
              <div className="text-center space-y-1">
                <h2 className="text-lg sm:text-xl font-semibold text-white">
                  AI Interviewer
                </h2>
                <p className="text-xs font-medium text-sky-300 capitalize">
                  {level} {role} • {interviewType}
                </p>
                <p className="text-[11px] text-light-400">
                  Tone: Constructive · Probing Depth: 2 Max · Adaptive
                </p>
              </div>
            </section>

            {/* 2. CANDIDATE CARD */}
            <section
              aria-label="Candidate"
              className="rounded-2xl border border-white/10 bg-gradient-to-b from-[#151722] to-[#0b0d14] p-4 sm:p-5 flex flex-col justify-between gap-3.5"
            >
              {/* Top Pill Row */}
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-300/90 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#082016]">
                  <UserRound className="size-3" aria-hidden="true" />
                  Candidate
                </span>

                <span
                  aria-live="polite"
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium truncate max-w-[190px]",
                    isMuted
                      ? "border-destructive-100/40 bg-destructive-100/15 text-destructive-100"
                      : thinkingPauseActive
                        ? "border-amber-400/40 bg-amber-500/15 text-amber-300"
                        : "border-white/10 bg-dark-200/90 text-light-100"
                  )}
                >
                  <span
                    className={cn(
                      "size-1.5 rounded-full shrink-0",
                      isMuted
                        ? "bg-destructive-100"
                        : thinkingPauseActive
                          ? "bg-amber-400 animate-pulse"
                          : "bg-emerald-400"
                    )}
                    aria-hidden="true"
                  />
                  <span className="truncate">
                    {userName || "Candidate"} |{" "}
                    {isMuted
                      ? "Muted"
                      : thinkingPauseActive
                        ? `Paused (${thinkingPauseRemainingSec}s)`
                        : callStatus === CallStatus.ACTIVE
                          ? "Active"
                          : "Ready"}
                  </span>
                </span>
              </div>

              {/* Center Framed Candidate Portrait Stage */}
              <div className="relative flex-1 min-h-[140px] sm:min-h-[156px] rounded-xl border border-white/10 bg-gradient-to-br from-[#1b1f31] via-[#121522] to-[#0d0f18] flex flex-col items-center justify-center p-4 overflow-hidden">
                <div className="relative">
                  <div
                    role="img"
                    aria-label={userName || "Candidate"}
                    className={cn(
                      "flex items-center justify-center rounded-full size-20 sm:size-24 bg-gradient-to-br from-primary-200/25 via-indigo-500/20 to-emerald-400/20 text-2xl sm:text-3xl font-bold tracking-wide text-primary-100 ring-2 transition-all select-none",
                      isMuted
                        ? "ring-destructive-100/60 opacity-75"
                        : callStatus === CallStatus.ACTIVE || isTestingMic
                          ? "ring-emerald-400/60 shadow-[0_0_20px_rgba(52,211,153,0.25)]"
                          : "ring-primary-200/30"
                    )}
                  >
                    {candidateInitials}
                  </div>
                  {isMuted && (
                    <span
                      className="absolute -bottom-1 -right-1 flex size-7 items-center justify-center rounded-full bg-destructive-100 text-white border-2 border-[#121522]"
                      aria-hidden="true"
                    >
                      <MicOff className="size-3.5" />
                    </span>
                  )}
                </div>
                <p className="mt-2.5 text-sm font-medium text-white">
                  {userName || "Candidate"}
                </p>
              </div>

              {/* Bottom Segmented LED Mic Level Meter */}
              <CandidateMicMeter
                level={micLevel}
                isMuted={isMuted}
                isActive={callStatus === CallStatus.ACTIVE || isTestingMic}
                deviceLabel={activeDeviceLabel}
              />
            </section>
          </div>

          {/* TABLET & MOBILE TRANSCRIPT ROW (hidden on lg+, shown on < lg) */}
          <LiveTranscriptPanel
            entries={captions}
            userName={userName}
            isLive={callStatus === CallStatus.ACTIVE}
            expanded={transcriptExpanded}
            onToggleExpanded={() => setTranscriptExpanded((prev) => !prev)}
            moduleSummary={`Module ${displayModuleIdx}/${safeTotal}`}
            className="lg:hidden"
          />

          {/* DECORATIVE WAVEFORM DIVIDER */}
          <div
            className="hidden md:flex items-center justify-center py-0.5 opacity-60"
            aria-hidden="true"
          >
            <div className="h-px w-20 bg-gradient-to-r from-transparent to-indigo-400/50" />
            <div className="flex items-center gap-[3px] px-2.5">
              {[6, 12, 8, 16, 10, 14, 7, 16, 10, 12, 6].map((h, i) => (
                <span
                  key={i}
                  className="w-[2px] rounded-full bg-indigo-300/80"
                  style={{ height: `${h}px` }}
                />
              ))}
            </div>
            <div className="h-px w-20 bg-gradient-to-l from-transparent to-indigo-400/50" />
          </div>

          {/* BOTTOM CONTROL DOCK (Sticky floating bar on mobile < md, centered row on md+) */}
          <div className="sticky bottom-0 z-30 -mx-4 sm:-mx-6 md:mx-0 px-3 sm:px-6 md:px-0 py-3 md:py-1 bg-[#08090D]/95 md:bg-transparent backdrop-blur-md md:backdrop-blur-none border-t border-white/10 md:border-0 flex flex-col items-center gap-2.5">
            {/* Inline End Interview Confirmation Dialog */}
            {confirmingEnd && (
              <div
                role="alertdialog"
                aria-label="Confirm ending interview"
                className="w-full max-w-xl flex flex-col sm:flex-row items-center justify-between gap-3 rounded-xl border border-destructive-100/40 bg-[#1a1014] px-4 py-3 text-xs sm:text-sm animate-fadeIn"
              >
                <span className="text-light-100 text-center sm:text-left">
                  End this interview early? Your answers so far will be saved.
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    ref={keepGoingBtnRef}
                    type="button"
                    onClick={() => {
                      setConfirmingEnd(false);
                      endBtnRef.current?.focus();
                    }}
                    className="min-h-10 px-4 rounded-full text-xs font-medium bg-dark-200 text-light-100 hover:bg-dark-300 cursor-pointer"
                  >
                    Keep Going
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmingEnd(false);
                      void handleDisconnect();
                    }}
                    className="min-h-10 px-4 rounded-full text-xs font-bold bg-destructive-100 text-white hover:bg-destructive-200 cursor-pointer"
                  >
                    Confirm End
                  </button>
                </div>
              </div>
            )}

            {/* 3-Button Touch-Target Control Dock */}
            <div
              className="w-full max-w-2xl grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5 sm:gap-3.5"
              data-testid="call-controls-bar"
            >
              {/* LEFT: Thinking Pause */}
              <button
                type="button"
                onClick={() => void handleToggleThinkingPause()}
                disabled={callStatus !== CallStatus.ACTIVE}
                aria-pressed={thinkingPauseActive}
                aria-label={
                  thinkingPauseActive
                    ? "Resume from Thinking Pause"
                    : "Thinking Pause to hold the floor"
                }
                className={cn(
                  "min-w-0 min-h-12 flex items-center justify-center sm:justify-start gap-1.5 sm:gap-2.5 rounded-xl border px-2 sm:px-4 py-2 text-left transition-all cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed",
                  thinkingPauseActive
                    ? "border-amber-400/50 bg-amber-500/20 text-amber-200"
                    : "border-white/10 bg-[#12141E]/90 text-light-100 hover:border-white/25 hover:bg-[#171a26]"
                )}
              >
                {thinkingPauseActive ? (
                  <PlayCircle
                    className="size-4 shrink-0 text-amber-300"
                    aria-hidden="true"
                  />
                ) : (
                  <PauseCircle
                    className="size-4 shrink-0 text-light-400"
                    aria-hidden="true"
                  />
                )}
                <div className="min-w-0 leading-tight">
                  <p className="text-xs sm:text-sm font-semibold text-white truncate">
                    {thinkingPauseActive ? (
                      <>
                        <span className="sm:hidden">{thinkingPauseRemainingSec}s</span>
                        <span className="hidden sm:inline">
                          Resume ({thinkingPauseRemainingSec}s)
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="sm:hidden">Pause</span>
                        <span className="hidden sm:inline">Thinking Pause</span>
                      </>
                    )}
                  </p>
                  <p className="hidden sm:block text-[10px] text-light-400 truncate">
                    Hold Floor · Spacebar
                  </p>
                </div>
              </button>

              {/* CENTER: Glowing Start Interview OR End Interview CTA */}
              {callStatus !== CallStatus.ACTIVE ? (
                <button
                  type="button"
                  onClick={handleCall}
                  disabled={callStatus === CallStatus.CONNECTING}
                  className="min-h-12 px-4 sm:px-7 rounded-full font-bold text-xs sm:text-sm text-[#04140a] bg-gradient-to-r from-[#22c55e] via-[#4ade80] to-[#22c55e] hover:brightness-105 active:scale-[0.98] shadow-[0_0_24px_rgba(74,222,128,0.45)] transition-all inline-flex items-center justify-center gap-2 sm:gap-2.5 cursor-pointer disabled:opacity-65 whitespace-nowrap"
                >
                  <span className="hidden sm:inline-flex items-center gap-[2px]" aria-hidden="true">
                    {[6, 12, 8, 14, 7].map((h, i) => (
                      <span
                        key={i}
                        className="w-[2px] rounded-full bg-[#04140a]/60"
                        style={{ height: `${h}px` }}
                      />
                    ))}
                  </span>
                  <span>
                    {callStatus === CallStatus.CONNECTING
                      ? "Connecting…"
                      : "Start Interview"}
                  </span>
                  <span className="hidden sm:inline-flex items-center gap-[2px]" aria-hidden="true">
                    {[7, 14, 8, 12, 6].map((h, i) => (
                      <span
                        key={i}
                        className="w-[2px] rounded-full bg-[#04140a]/60"
                        style={{ height: `${h}px` }}
                      />
                    ))}
                  </span>
                </button>
              ) : (
                <button
                  ref={endBtnRef}
                  type="button"
                  onClick={() => {
                    if (requireEndConfirmation && !confirmingEnd) {
                      setConfirmingEnd(true);
                      return;
                    }
                    setConfirmingEnd(false);
                    void handleDisconnect();
                  }}
                  className="min-h-12 px-4 sm:px-7 rounded-full font-bold text-xs sm:text-sm text-white bg-destructive-100 hover:bg-destructive-200 shadow-[0_0_20px_rgba(247,83,83,0.35)] transition-all inline-flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer whitespace-nowrap"
                >
                  <PhoneOff className="size-4 shrink-0" aria-hidden="true" />
                  <span>End Interview</span>
                </button>
              )}

              {/* RIGHT: Mute (when active) OR Audio Settings / Mic Test (when standby) */}
              {callStatus === CallStatus.ACTIVE ? (
                <button
                  type="button"
                  onClick={() => void handleToggleMute()}
                  aria-pressed={isMuted}
                  aria-label={isMuted ? "Unmute microphone" : "Mute microphone"}
                  className={cn(
                    "min-w-0 min-h-12 flex items-center justify-center sm:justify-start gap-1.5 sm:gap-2.5 rounded-xl border px-2 sm:px-4 py-2 text-left transition-all cursor-pointer",
                    isMuted
                      ? "border-destructive-100/50 bg-destructive-100/15 text-destructive-100"
                      : "border-white/10 bg-[#12141E]/90 text-light-100 hover:border-white/25 hover:bg-[#171a26]"
                  )}
                >
                  {isMuted ? (
                    <MicOff className="size-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <Mic className="size-4 shrink-0 text-emerald-400" aria-hidden="true" />
                  )}
                  <div className="min-w-0 leading-tight">
                    <p className="text-xs sm:text-sm font-semibold text-white truncate">
                      <span className="sm:hidden">
                        {isMuted ? "Unmute" : "Mute"}
                      </span>
                      <span className="hidden sm:inline">
                        {isMuted ? "Unmute Mic" : "Mute Mic"}
                      </span>
                    </p>
                    <p className="hidden sm:block text-[10px] text-light-400 truncate">
                      {isMuted ? "Audio paused" : "Mic live"}
                    </p>
                  </div>
                </button>
              ) : (
                <div ref={audioMenuRef} className="relative min-w-0">
                  <button
                    type="button"
                    aria-expanded={audioSettingsOpen}
                    aria-haspopup="dialog"
                    onClick={() => setAudioSettingsOpen((prev) => !prev)}
                    className={cn(
                      "w-full min-w-0 min-h-12 flex items-center justify-center sm:justify-start gap-1.5 sm:gap-2.5 rounded-xl border px-2 sm:px-4 py-2 text-left transition-all cursor-pointer",
                      audioSettingsOpen || isTestingMic
                        ? "border-primary-200/45 bg-primary-200/15 text-primary-100"
                        : "border-white/10 bg-[#12141E]/90 text-light-100 hover:border-white/25 hover:bg-[#171a26]"
                    )}
                  >
                    <Mic
                      className={cn(
                        "size-4 shrink-0",
                        isTestingMic ? "text-emerald-400" : "text-light-400"
                      )}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 leading-tight">
                      <p className="text-xs sm:text-sm font-semibold text-white truncate">
                        <span className="sm:hidden">Audio</span>
                        <span className="hidden sm:inline">Audio Settings</span>
                      </p>
                      <p className="hidden sm:block text-[10px] text-light-400 truncate">
                        {isTestingMic ? "Mic test active" : "Mic Test"}
                      </p>
                    </div>
                  </button>

                  {/* Compact Floating Audio Settings Popover */}
                  {audioSettingsOpen && (
                    <div
                      role="dialog"
                      aria-label="Audio Settings"
                      className="absolute right-0 bottom-full mb-2.5 z-40 w-72 rounded-2xl border border-white/15 bg-[#12141E] p-4 shadow-2xl space-y-3 animate-fadeIn"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold uppercase tracking-wider text-white">
                          Audio Settings
                        </span>
                        <button
                          type="button"
                          onClick={() => setAudioSettingsOpen(false)}
                          aria-label="Close audio settings"
                          className="rounded-lg p-1 text-light-400 hover:text-white cursor-pointer"
                        >
                          <X className="size-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-light-400">
                          {isTestingMic
                            ? "Speak to watch LED meter"
                            : "Verify your microphone"}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            isTestingMic ? stopMicMeter() : void startMicMeter()
                          }
                          className={cn(
                            "rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors",
                            isTestingMic
                              ? "border border-white/15 bg-dark-300 text-light-100 hover:bg-dark-200"
                              : "bg-primary-200 text-dark-100 hover:bg-primary-100"
                          )}
                        >
                          {isTestingMic ? "Stop Test" : "Test Mic"}
                        </button>
                      </div>

                      {micTestError && (
                        <p
                          role="alert"
                          className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-100"
                        >
                          {micTestError}
                        </p>
                      )}

                      {micDevices.length > 1 && (
                        <div className="space-y-1.5 pt-1 border-t border-white/10">
                          <p className="text-[11px] font-medium text-light-400">
                            Input Device
                          </p>
                          <ul className="max-h-36 overflow-y-auto space-y-1 list-none">
                            {micDevices.map((dev) => {
                              const selected = dev.deviceId === selectedDeviceId;
                              return (
                                <li key={dev.deviceId}>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedDeviceId(dev.deviceId);
                                      if (isTestingMic) {
                                        void startMicMeter(dev.deviceId);
                                      }
                                    }}
                                    className={cn(
                                      "w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs cursor-pointer transition-colors",
                                      selected
                                        ? "bg-primary-200/15 text-primary-100 font-semibold"
                                        : "text-light-100 hover:bg-white/5"
                                    )}
                                  >
                                    <span className="truncate">{dev.label}</span>
                                    {selected && (
                                      <Check
                                        className="size-3.5 shrink-0 text-primary-200"
                                        aria-hidden="true"
                                      />
                                    )}
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            <p className="text-[11px] text-light-400 text-center max-w-lg leading-snug">
              Natural pauses are supported. Use Thinking Pause anytime to hold
              the floor without interruption.
            </p>
          </div>
        </div>

        {/* RIGHT COLUMN (lg+): FULL-HEIGHT LIVE TRANSCRIPT SIDEBAR */}
        <LiveTranscriptPanel
          entries={captions}
          userName={userName}
          isLive={callStatus === CallStatus.ACTIVE}
          expanded={true}
          onToggleExpanded={() => {}}
          className="hidden lg:flex h-full min-h-[420px] max-h-[540px]"
        />
      </div>
    </div>
  );
};

export default Agent;
