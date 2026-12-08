"use client";

import React, { useState } from "react";
import {
  Captions,
  CaptionsOff,
  Mic,
  MicOff,
  PauseCircle,
  PhoneOff,
  PlayCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";

export interface CallControlsBarProps {
  isMuted: boolean;
  onToggleMute: () => void;
  thinkingPauseActive: boolean;
  thinkingPauseRemainingSec: number;
  onToggleThinkingPause: () => void;
  captionsExpanded: boolean;
  onToggleCaptions: () => void;
  onEndInterview: () => void;
  requireEndConfirmation: boolean;
  disabled?: boolean;
}

export function CallControlsBar({
  isMuted,
  onToggleMute,
  thinkingPauseActive,
  thinkingPauseRemainingSec,
  onToggleThinkingPause,
  captionsExpanded,
  onToggleCaptions,
  onEndInterview,
  requireEndConfirmation,
  disabled = false,
}: CallControlsBarProps) {
  const [confirmingEnd, setConfirmingEnd] = useState(false);

  const handleEndClick = () => {
    if (requireEndConfirmation && !confirmingEnd) {
      setConfirmingEnd(true);
      return;
    }
    setConfirmingEnd(false);
    onEndInterview();
  };

  return (
    <div className="w-full flex flex-col items-center gap-3">
      <div
        className="flex flex-wrap items-center justify-center gap-3 px-4 py-3 rounded-2xl border border-white/10 dark-gradient"
        data-testid="call-controls-bar"
      >
        {/* Mic Mute toggle */}
        <button
          type="button"
          onClick={onToggleMute}
          disabled={disabled}
          aria-pressed={isMuted}
          aria-label={isMuted ? "Unmute microphone" : "Mute microphone"}
          className={cn(
            "flex items-center gap-2 px-4 py-2.5 rounded-full text-sm font-medium border transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
            isMuted
              ? "bg-destructive-100/15 text-destructive-100 border-destructive-100/40 hover:bg-destructive-100/25"
              : "bg-dark-200 text-light-100 border-white/10 hover:bg-dark-300",
          )}
        >
          {isMuted ? <MicOff className="size-4" /> : <Mic className="size-4" />}
          <span>{isMuted ? "Unmute" : "Mute"}</span>
        </button>

        {/* Thinking Pause toggle */}
        <button
          type="button"
          onClick={onToggleThinkingPause}
          disabled={disabled}
          aria-pressed={thinkingPauseActive}
          aria-label={
            thinkingPauseActive
              ? "Resume from Thinking Pause"
              : "Hold the floor with Thinking Pause"
          }
          className={cn(
            "flex items-center gap-2 px-4 py-2.5 rounded-full text-sm font-medium border transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
            thinkingPauseActive
              ? "bg-amber-500/20 text-amber-200 border-amber-400/50 hover:bg-amber-500/30"
              : "bg-dark-200 text-light-100 border-white/10 hover:bg-dark-300",
          )}
        >
          {thinkingPauseActive ? (
            <PlayCircle className="size-4 text-amber-300" />
          ) : (
            <PauseCircle className="size-4 text-primary-200" />
          )}
          <span>{thinkingPauseActive ? "Resume" : "Thinking Pause"}</span>
          {thinkingPauseActive && (
            <span
              className="ml-0.5 px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-200 font-mono text-xs font-semibold"
              data-testid="thinking-pause-timer"
            >
              {Math.max(0, thinkingPauseRemainingSec)}s
            </span>
          )}
        </button>

        {/* Captions expand/collapse toggle */}
        <button
          type="button"
          onClick={onToggleCaptions}
          disabled={disabled}
          aria-pressed={captionsExpanded}
          aria-label={
            captionsExpanded ? "Collapse live captions" : "Expand live captions"
          }
          className={cn(
            "flex items-center gap-2 px-4 py-2.5 rounded-full text-sm font-medium border transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
            captionsExpanded
              ? "bg-primary-200/15 text-primary-100 border-primary-200/40 hover:bg-primary-200/25"
              : "bg-dark-200 text-light-100 border-white/10 hover:bg-dark-300",
          )}
        >
          {captionsExpanded ? (
            <Captions className="size-4 text-primary-200" />
          ) : (
            <CaptionsOff className="size-4 text-light-400" />
          )}
          <span>{captionsExpanded ? "Hide Captions" : "Captions"}</span>
        </button>

        {/* End Interview button */}
        <button
          type="button"
          onClick={handleEndClick}
          disabled={disabled}
          className="flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-bold text-white bg-destructive-100 hover:bg-destructive-200 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <PhoneOff className="size-4" />
          <span>End Interview</span>
        </button>
      </div>

      {/* Inline confirmation prompt when ending mid-interview */}
      {confirmingEnd && (
        <div
          className="flex flex-wrap items-center justify-center gap-3 px-4 py-2.5 rounded-xl bg-destructive-100/10 border border-destructive-100/30 text-sm animate-fadeIn"
          role="alertdialog"
          aria-label="Confirm ending interview"
        >
          <span className="text-light-100">
            End this interview early? Your answers so far will be saved.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmingEnd(false)}
              className="px-3 py-1.5 rounded-full text-xs font-medium bg-dark-200 text-light-100 hover:bg-dark-300 cursor-pointer"
            >
              Keep Going
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmingEnd(false);
                onEndInterview();
              }}
              className="px-3 py-1.5 rounded-full text-xs font-bold bg-destructive-100 text-white hover:bg-destructive-200 cursor-pointer"
            >
              Confirm End
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
