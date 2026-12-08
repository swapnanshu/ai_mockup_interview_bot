"use client";

import { cn } from "@/lib/utils";
import Image from "next/image";
import { useRouter } from "next/navigation";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Room, RoomEvent, ConnectionState, Track } from "livekit-client";

// ── Status enum ──────────────────────────────────────────────────────
enum CallStatus {
  INACTIVE = "INACTIVE",
  CONNECTING = "CONNECTING",
  ACTIVE = "ACTIVE",
  FINISHING = "FINISHING",
  ERROR = "ERROR",
}

interface SavedMessage {
  role: "user" | "assistant";
  content: string;
}

interface AgentProps {
  userName: string;
  userId?: string;
  interviewId?: string;
  feedbackId?: string;
  type: "generate" | "interview";
  questions?: string[];
}

// ── Step definitions ─────────────────────────────────────────────────
const GENERATE_STEPS = [
  { icon: "🎙️", label: "Listening to your preferences…" },
  { icon: "🧠", label: "Generating interview questions with AI…" },
  { icon: "✅", label: "Interview ready! Redirecting to dashboard…" },
];

const FEEDBACK_STEPS = [
  { icon: "📝", label: "Processing your interview transcript…" },
  { icon: "🔍", label: "Analysing communication & technical depth…" },
  { icon: "⭐", label: "Scoring your responses across 5 categories…" },
  { icon: "📊", label: "Building your personalised feedback report…" },
];

// ── Component ────────────────────────────────────────────────────────
const Agent = ({
  userName,
  userId,
  type,
  interviewId,
  feedbackId,
  questions,
}: AgentProps) => {
  const router = useRouter();
  const roomRef = useRef<Room | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  // Pre-acquired mic track — obtained on mount, before user ever clicks Call
  const micStreamRef = useRef<MediaStream | null>(null);

  const [callStatus, setCallStatus] = useState<CallStatus>(CallStatus.INACTIVE);
  const [messages, setMessages] = useState<SavedMessage[]>([]);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [lastMessage, setLastMessage] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [genStep, setGenStep] = useState(0);
  const [feedStep, setFeedStep] = useState(0);

  // ── Pre-acquire microphone on mount ───────────────────────
  // This triggers the browser's mic permission dialog early,
  // so when user clicks Call there's zero permission delay.
  useEffect(() => {
    navigator.mediaDevices
      .getUserMedia({ audio: true, video: false })
      .then((stream) => {
        micStreamRef.current = stream;
        // Stop the tracks immediately — we just wanted the permission grant.
        // LiveKit will re-acquire when connecting.
        stream.getTracks().forEach((t) => t.stop());
        micStreamRef.current = null;
      })
      .catch(() => {
        // User denied permission — we'll handle gracefully on call attempt
        console.warn(
          "[Agent] Mic pre-acquisition denied — will retry on Call click.",
        );
      });
  }, []);

  // ── Generate step auto-advance ticker ─────────────────────
  useEffect(() => {
    if (callStatus !== CallStatus.ACTIVE || type !== "generate") return;
    const t = setInterval(
      () => setGenStep((s) => Math.min(s + 1, GENERATE_STEPS.length - 2)),
      18000,
    );
    return () => clearInterval(t);
  }, [callStatus, type]);

  // ── Feedback step ticker (after interview ends) ────────────
  useEffect(() => {
    if (callStatus !== CallStatus.FINISHING || type !== "interview") return;
    let i = 0;
    const t = setInterval(() => {
      i++;
      setFeedStep(i);
      if (i >= FEEDBACK_STEPS.length - 1) clearInterval(t);
    }, 2000);
    return () => clearInterval(t);
  }, [callStatus, type]);

  // ── Start a call ───────────────────────────────────────────
  const handleCall = useCallback(async () => {
    setCallStatus(CallStatus.CONNECTING);
    setErrorMsg("");
    setMessages([]);
    setGenStep(0);
    setFeedStep(0);

    try {
      if (!interviewId) {
        throw new Error("Missing interviewId");
      }

      // Create an immutable Attempt first (ADR 0005 / ADR 0007)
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

      const { attemptId } = await attemptResp.json();

      // Request LiveKit token with lightweight ID-only dispatch metadata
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

      const { token, serverUrl } = await resp.json();

      // ── Build Room with audio-only, low-latency settings ──
      const room = new Room({
        adaptiveStream: true,
        dynacast: true,
        audioCaptureDefaults: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        // Disable video entirely — reduces SDP negotiation overhead
        videoCaptureDefaults: {
          resolution: { width: 0, height: 0, frameRate: 0 },
        },
      });
      roomRef.current = room;

      // ── Room event wiring ──────────────────────────────────
      room.on(RoomEvent.Connected, () => {
        setCallStatus(CallStatus.ACTIVE);
        console.log("[Room] Connected ✓");
      });

      room.on(RoomEvent.Disconnected, () => {
        console.log("[Room] Disconnected");
        if (type === "generate") {
          setGenStep(GENERATE_STEPS.length - 1);
          setCallStatus(CallStatus.FINISHING);
        } else {
          setCallStatus(CallStatus.FINISHING);
        }
        roomRef.current = null;
      });

      room.on(RoomEvent.TrackSubscribed, (track, publication, participant) => {
        console.log(
          `[Room] Track subscribed: ${track.kind} from ${participant.identity}`,
        );
        if (track.kind === Track.Kind.Audio) {
          console.log("[Room] Attaching audio track to DOM...");
          if (audioRef.current) {
            track.attach(audioRef.current);
            console.log("[Room] Audio track attached ✓");
          } else {
            console.error(
              "[Room] Audio element ref is null, cannot attach track!",
            );
          }
        }
      });

      room.on(RoomEvent.ParticipantConnected, (p) => {
        console.log("[Room] Participant connected:", p.identity, p.metadata);
      });

      room.on(RoomEvent.ParticipantDisconnected, (p) => {
        console.log("[Room] Participant disconnected:", p.identity);
        if (!p.isLocal) {
          setIsSpeaking(false);
          void room.disconnect();
        }
      });

      room.on(RoomEvent.ConnectionStateChanged, (state) => {
        console.log("[Room] Connection state changed:", state);
        if (state === ConnectionState.Reconnecting) {
          console.warn("[Room] Reconnecting…");
        }
      });

      // Who is speaking → agent avatar pulse
      room.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
        setIsSpeaking(speakers.some((p) => !p.isLocal));
      });

      // Real-time transcript from agent data channel
      room.on(RoomEvent.DataReceived, (payload, participant, _kind, topic) => {
        if (topic !== "lk.transcription") return;
        try {
          const raw = new TextDecoder().decode(payload);
          const data = JSON.parse(raw);
          console.log("[Room] Data received:", topic, data);
          if (data.final && data.text) {
            const role: "user" | "assistant" = participant?.isLocal
              ? "user"
              : "assistant";
            setMessages((prev) => [...prev, { role, content: data.text }]);
          }
        } catch {
          // ignore malformed frames
        }
      });

      // ── Connect and publish mic ───────────────────────────
      console.log("[Room] Connecting to:", serverUrl);

      // Pre-warm connection to reduce latency
      await room.prepareConnection(serverUrl, token);

      await room.connect(serverUrl, token);
      await room.localParticipant.setMicrophoneEnabled(true);
      console.log("[Room] Handshake complete ✓");
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "An unexpected error occurred.";
      console.error("[Agent] Call error:", err);
      setErrorMsg(msg);
      setCallStatus(CallStatus.ERROR);
      roomRef.current?.disconnect();
      roomRef.current = null;
    }
  }, [type, interviewId, feedbackId, questions]);

  // ── End call manually ──────────────────────────────────────
  const handleDisconnect = useCallback(async () => {
    await roomRef.current?.disconnect();
    roomRef.current = null;
    setCallStatus(CallStatus.FINISHING);
  }, []);

  // ── Navigation after session ends ─────────────────────────
  useEffect(() => {
    if (callStatus !== CallStatus.FINISHING) return;

    const delay = type === "generate" ? 3500 : 2500;
    const timer = setTimeout(() => {
      if (type === "generate") {
        router.push("/");
      } else if (interviewId) {
        router.push(`/interview/${interviewId}/feedback`);
      } else {
        router.push("/");
      }
    }, delay);

    return () => clearTimeout(timer);
  }, [callStatus, type, interviewId, router]);

  // ── Track last transcript line for subtitle display ────────
  useEffect(() => {
    if (messages.length > 0)
      setLastMessage(messages[messages.length - 1].content);
  }, [messages]);

  // ── Cleanup ────────────────────────────────────────────────
  useEffect(() => {
    return () => {
      roomRef.current?.disconnect();
    };
  }, []);

  // ─────────────────────────────────────────────────────────────────
  // RENDER: Generate mode — post-call success screen + redirect
  // ─────────────────────────────────────────────────────────────────
  if (type === "generate" && callStatus === CallStatus.FINISHING) {
    return (
      <div className="flex flex-col items-center justify-center gap-8 min-h-[400px] animate-fadeIn">
        <div className="flex flex-col items-center gap-4">
          <div className="relative size-24 blue-gradient rounded-full flex items-center justify-center">
            <span className="text-4xl">🎉</span>
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary-200 opacity-25" />
          </div>
          <h2 className="text-center">Interview Created!</h2>
          <p className="text-light-400 text-center max-w-sm">
            Your mock interview is ready. Taking you to the dashboard…
          </p>
        </div>

        <div className="flex flex-col gap-3 w-full max-w-sm">
          {GENERATE_STEPS.map((step, i) => (
            <div
              key={i}
              className={cn(
                "flex items-center gap-3 px-4 py-3 rounded-xl border transition-all duration-500",
                i <= genStep
                  ? "bg-primary-200/10 border-primary-200/30"
                  : "opacity-30 border-transparent",
              )}
            >
              <span className="text-xl">{step.icon}</span>
              <p
                className={cn(
                  "text-sm flex-1",
                  i <= genStep ? "text-white" : "text-light-400",
                )}
              >
                {step.label}
              </p>
              {i < genStep && (
                <span className="text-success-100 font-bold text-sm">✓</span>
              )}
              {i === genStep && (
                <span className="size-4 rounded-full border-2 border-primary-200 border-t-transparent animate-spin" />
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────────
  // RENDER: Interview mode — feedback progress screen
  // ─────────────────────────────────────────────────────────────────
  if (type === "interview" && callStatus === CallStatus.FINISHING) {
    return (
      <div className="flex flex-col items-center justify-center gap-8 min-h-[400px] animate-fadeIn">
        <div className="flex flex-col items-center gap-4">
          <div className="relative size-24 blue-gradient rounded-full flex items-center justify-center">
            <Image
              src="/ai-avatar.png"
              alt="AI"
              width={56}
              height={48}
              className="object-cover"
            />
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary-200 opacity-20" />
          </div>
          <h2 className="text-center">Analysing Your Interview</h2>
          <p className="text-light-400 text-center max-w-sm">
            Our AI is reviewing your responses and preparing detailed feedback…
          </p>
        </div>

        <div className="flex flex-col gap-3 w-full max-w-sm">
          {FEEDBACK_STEPS.map((step, i) => (
            <div
              key={i}
              className={cn(
                "flex items-center gap-3 px-4 py-3 rounded-xl border transition-all duration-700",
                i <= feedStep
                  ? "bg-primary-200/10 border-primary-200/30"
                  : "opacity-30 border-transparent",
              )}
            >
              <span className="text-xl">{step.icon}</span>
              <p
                className={cn(
                  "text-sm flex-1",
                  i <= feedStep ? "text-white" : "text-light-400",
                )}
              >
                {step.label}
              </p>
              {i < feedStep && (
                <span className="text-success-100 font-bold text-sm">✓</span>
              )}
              {i === feedStep && (
                <span className="size-4 rounded-full border-2 border-primary-200 border-t-transparent animate-spin" />
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────────
  // RENDER: Error state
  // ─────────────────────────────────────────────────────────────────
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

  // ─────────────────────────────────────────────────────────────────
  // RENDER: Main call view
  // ─────────────────────────────────────────────────────────────────
  return (
    <>
      {/* Hidden audio element for LiveKit playback */}
      <audio ref={audioRef} autoPlay />

      {/* ── Avatar cards ─────────────────────────────────────── */}
      <div className="call-view">
        {/* AI interviewer */}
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

          {/* Live status badge */}
          <div
            className={cn(
              "flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium transition-all duration-300",
              callStatus === CallStatus.ACTIVE
                ? "bg-success-100/10 text-success-100 border border-success-100/20"
                : callStatus === CallStatus.CONNECTING
                  ? "bg-primary-200/10 text-primary-200 border border-primary-200/20"
                  : "bg-dark-200 text-light-600 border border-transparent",
            )}
          >
            <span
              className={cn(
                "size-1.5 rounded-full",
                callStatus === CallStatus.ACTIVE
                  ? "bg-success-100 animate-pulse"
                  : callStatus === CallStatus.CONNECTING
                    ? "bg-primary-200 animate-pulse"
                    : "bg-light-600",
              )}
            />
            {callStatus === CallStatus.ACTIVE
              ? isSpeaking
                ? "Speaking…"
                : "Listening…"
              : callStatus === CallStatus.CONNECTING
                ? "Connecting…"
                : "Standby"}
          </div>
        </div>

        {/* User card */}
        <div className="card-border">
          <div className="card-content">
            <Image
              alt={userName}
              src="/user-avatar.png"
              width={540}
              height={540}
              className="rounded-full object-cover size-[120px]"
            />
            <h3>{userName}</h3>
          </div>
        </div>
      </div>

      {/* ── Real-time subtitle ticker ────────────────────────── */}
      {messages.length > 0 && (
        <div className="transcript-border">
          <div className="transcript">
            <p
              key={lastMessage}
              className={cn(
                "transition-opacity duration-500 opacity-0",
                "animate-fadeIn opacity-100",
              )}
            >
              {lastMessage}
            </p>
          </div>
        </div>
      )}

      {/* ── Context hint during active call ─────────────────── */}
      {callStatus === CallStatus.ACTIVE && (
        <p className="text-center text-light-600 text-xs mt-1 animate-fadeIn">
          {type === "generate"
            ? "💬 Answer each question naturally — the AI will collect your preferences"
            : "🎙️ Speak clearly and take your time — your interview is in progress"}
        </p>
      )}

      {/* ── Call / End controls ──────────────────────────────── */}
      <div className="w-full flex justify-center mt-2">
        {callStatus !== CallStatus.ACTIVE ? (
          <button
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
              {callStatus === CallStatus.INACTIVE
                ? "Call"
                : callStatus === CallStatus.CONNECTING
                  ? ". . ."
                  : "Call Again"}
            </span>
          </button>
        ) : (
          <button className="btn-disconnect" onClick={handleDisconnect}>
            End
          </button>
        )}
      </div>
    </>
  );
};

export default Agent;
