"use client";

import React from "react";
import { Mic, MicOff } from "lucide-react";
import { cn } from "@/lib/utils";

interface CandidateMicMeterProps {
  /** Normalized audio input level from 0 to 100 */
  level: number;
  isMuted: boolean;
  isActive: boolean;
  deviceLabel?: string;
}

const TOTAL_BARS = 36;

export function CandidateMicMeter({
  level,
  isMuted,
  isActive,
  deviceLabel = "Default",
}: CandidateMicMeterProps) {
  const clampedLevel = isMuted ? 0 : Math.max(0, Math.min(100, level));
  // Show a gentle subtle baseline (3 bars) when active & unmuted so the user knows mic is live
  const litBars = isMuted
    ? 0
    : isActive
      ? Math.max(3, Math.round((clampedLevel / 100) * TOTAL_BARS))
      : Math.round((clampedLevel / 100) * TOTAL_BARS);

  return (
    <div className="w-full flex flex-col gap-2">
      {/* Segmented LED Bar Row */}
      <div
        role="meter"
        aria-label="Microphone input level"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clampedLevel}
        className="w-full flex items-center gap-[3px] h-3.5"
      >
        {Array.from({ length: TOTAL_BARS }).map((_, idx) => {
          const isLit = idx < litBars;
          const pct = (idx + 1) / TOTAL_BARS;

          let activeColor = "bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.45)]";
          if (pct > 0.8) {
            activeColor = "bg-rose-500 shadow-[0_0_6px_rgba(244,63,94,0.45)]";
          } else if (pct > 0.62) {
            activeColor = "bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.45)]";
          }

          return (
            <span
              key={idx}
              className={cn(
                "flex-1 h-full rounded-full transition-colors duration-75",
                isLit ? activeColor : "bg-white/10"
              )}
            />
          );
        })}
      </div>

      {/* Mic Status Caption */}
      <div className="flex items-center justify-between gap-2 text-[11px] text-light-400">
        <span className="inline-flex items-center gap-1.5 min-w-0">
          {isMuted ? (
            <MicOff
              className="size-3.5 shrink-0 text-destructive-100"
              aria-hidden="true"
            />
          ) : (
            <Mic
              className={cn(
                "size-3.5 shrink-0",
                isActive ? "text-emerald-400" : "text-light-400"
              )}
              aria-hidden="true"
            />
          )}
          <span className="truncate">
            Mic:{" "}
            <strong
              className={cn(
                "font-medium",
                isMuted
                  ? "text-destructive-100"
                  : isActive
                    ? "text-emerald-300"
                    : "text-light-100"
              )}
            >
              {isMuted ? "Muted" : isActive ? "Active" : "Standby"}
            </strong>{" "}
            · {deviceLabel}
          </span>
        </span>
      </div>
    </div>
  );
}

export default CandidateMicMeter;
