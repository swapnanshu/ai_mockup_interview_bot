"use client";

import React from "react";
import { Clock, Layers, PauseCircle, Radio, Volume2, Wifi } from "lucide-react";
import { cn } from "@/lib/utils";

export type CallHeaderStatus =
  | "standby"
  | "connecting"
  | "reconnecting"
  | "listening"
  | "thinking_pause"
  | "speaking";

export interface CallProgressHeaderProps {
  moduleIndex: number;
  totalModules: number;
  moduleTitle: string;
  remainingSec: number;
  softWrapUp: boolean;
  status: CallHeaderStatus;
  durationLabel?: string;
}

function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(clamped / 60);
  const seconds = clamped % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

const STATUS_META: Record<
  CallHeaderStatus,
  {
    label: string;
    badgeClass: string;
    dotClass: string;
  }
> = {
  standby: {
    label: "Ready",
    badgeClass: "bg-dark-200 text-light-400 border-white/10",
    dotClass: "bg-light-600",
  },
  connecting: {
    label: "Connecting",
    badgeClass: "bg-primary-200/10 text-primary-200 border-primary-200/30",
    dotClass: "bg-primary-200 animate-pulse",
  },
  reconnecting: {
    label: "Reconnecting",
    badgeClass: "bg-amber-500/10 text-amber-300 border-amber-400/30",
    dotClass: "bg-amber-400 animate-pulse",
  },
  listening: {
    label: "Listening",
    badgeClass: "bg-success-100/10 text-success-100 border-success-100/30",
    dotClass: "bg-success-100 animate-pulse",
  },
  thinking_pause: {
    label: "Thinking Pause",
    badgeClass: "bg-amber-500/15 text-amber-300 border-amber-400/40",
    dotClass: "bg-amber-400 animate-pulse",
  },
  speaking: {
    label: "Speaking",
    badgeClass: "bg-primary-200/15 text-primary-100 border-primary-200/40",
    dotClass: "bg-primary-200 animate-ping",
  },
};

export function CallProgressHeader({
  moduleIndex,
  totalModules,
  moduleTitle,
  remainingSec,
  softWrapUp,
  status,
  durationLabel,
}: CallProgressHeaderProps) {
  const safeTotal = Math.max(1, totalModules);
  const displayIndex = Math.min(Math.max(1, moduleIndex + 1), safeTotal);
  const progressPct = Math.round((displayIndex / safeTotal) * 100);
  const statusInfo = STATUS_META[status];

  const renderStatusIcon = () => {
    switch (status) {
      case "speaking":
        return <Volume2 className="size-3.5 shrink-0" />;
      case "thinking_pause":
        return <PauseCircle className="size-3.5 shrink-0" />;
      case "connecting":
      case "reconnecting":
        return <Wifi className="size-3.5 shrink-0" />;
      default:
        return <Radio className="size-3.5 shrink-0" />;
    }
  };

  return (
    <div
      className="w-full rounded-2xl border border-white/10 dark-gradient px-5 py-3.5 flex flex-wrap items-center justify-between gap-4"
      data-testid="call-progress-header"
    >
      {/* Module progress */}
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <div className="size-9 rounded-xl bg-primary-200/10 border border-primary-200/20 flex items-center justify-center shrink-0">
          <Layers className="size-4 text-primary-200" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-semibold uppercase tracking-wider text-primary-200">
              Module {displayIndex} of {safeTotal}
            </span>
            {durationLabel && (
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-dark-200 text-light-400 border border-white/5">
                {durationLabel}
              </span>
            )}
          </div>
          <p className="text-sm font-medium text-white truncate">
            {moduleTitle || "Preparing interview plan"}
          </p>
          <div className="mt-1.5 h-1 w-full max-w-xs rounded-full bg-dark-200 overflow-hidden">
            <div
              className="h-full rounded-full bg-primary-200 transition-all duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Right side: countdown timer + connection/agent-state pill */}
      <div className="flex items-center gap-3 shrink-0">
        <div
          className={cn(
            "flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-mono font-semibold border transition-colors",
            softWrapUp
              ? "bg-amber-500/10 text-amber-300 border-amber-400/30"
              : "bg-dark-200 text-light-100 border-white/10",
          )}
          title={
            softWrapUp
              ? "Wrapping up session soon"
              : "Estimated time remaining"
          }
          data-testid="call-timer"
        >
          <Clock className="size-3.5 shrink-0" />
          <span>{formatCountdown(remainingSec)}</span>
          {softWrapUp && (
            <span className="font-sans text-[11px] font-medium ml-1">
              Wrap-up
            </span>
          )}
        </div>

        <div
          className={cn(
            "flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border transition-all duration-300",
            statusInfo.badgeClass,
          )}
          data-testid="call-status-pill"
        >
          <span className={cn("size-1.5 rounded-full", statusInfo.dotClass)} />
          {renderStatusIcon()}
          <span>{statusInfo.label}</span>
        </div>
      </div>
    </div>
  );
}
