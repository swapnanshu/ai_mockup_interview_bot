"use client";

import React from "react";
import { cn } from "@/lib/utils";

interface VoiceVisualizerOrbProps {
  isSpeaking: boolean;
  isConnecting?: boolean;
  compact?: boolean;
}

const LEFT_BARS = [14, 24, 18, 36, 52, 32, 64, 44, 28, 48, 22, 16];
const RIGHT_BARS = [16, 22, 48, 28, 44, 64, 32, 52, 36, 18, 24, 14];

export function VoiceVisualizerOrb({
  isSpeaking,
  isConnecting = false,
  compact = false,
}: VoiceVisualizerOrbProps) {
  const orbSize = compact ? "size-20 sm:size-24" : "size-24 sm:size-28";

  return (
    <div
      className="relative w-full flex items-center justify-center py-2 sm:py-3 select-none"
      aria-hidden="true"
    >
      {/* Subtle horizontal horizon line */}
      <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-px bg-gradient-to-r from-transparent via-violet-400/40 to-transparent" />

      <div className="relative z-10 flex items-center justify-center gap-1.5 sm:gap-2.5 w-full max-w-[340px]">
        {/* Left Waveform Bars (violet -> indigo) */}
        <div className="flex items-center justify-end gap-[3px] sm:gap-1 flex-1 h-16">
          {LEFT_BARS.map((heightPct, idx) => (
            <span
              key={`l-${idx}`}
              className={cn(
                "w-[2.5px] sm:w-[3px] rounded-full bg-gradient-to-t from-violet-500/80 via-indigo-400 to-sky-300 transition-all duration-300",
                isSpeaking && "origin-center"
              )}
              style={{
                height: `${Math.max(12, Math.round((heightPct / 100) * (isSpeaking ? 64 : 38)))}px`,
                animation: isSpeaking
                  ? `waveBarPulse ${0.55 + (idx % 4) * 0.14}s ease-in-out ${idx * 0.05}s infinite`
                  : isConnecting
                    ? `waveBarPulse 1.4s ease-in-out ${idx * 0.08}s infinite`
                    : undefined,
                opacity: isSpeaking ? 0.95 : 0.55,
              }}
            />
          ))}
        </div>

        {/* Center Plasma Orb */}
        <div
          className={cn(
            "relative shrink-0 rounded-full flex items-center justify-center",
            orbSize
          )}
          style={{
            animation: isSpeaking
              ? "orbBreathe 1.6s ease-in-out infinite"
              : "orbBreathe 3.8s ease-in-out infinite",
          }}
        >
          {/* Outer glow halo */}
          <div
            className={cn(
              "absolute -inset-2 rounded-full blur-xl transition-opacity duration-500",
              isSpeaking
                ? "bg-gradient-to-tr from-violet-500/50 via-indigo-400/40 to-cyan-400/50 opacity-100"
                : "bg-gradient-to-tr from-violet-500/30 via-indigo-500/20 to-cyan-400/30 opacity-70"
            )}
          />

          {/* Orb glass shell + inner SVG plasma waves */}
          <svg
            viewBox="0 0 120 120"
            className="relative size-full drop-shadow-[0_0_16px_rgba(129,140,248,0.45)]"
            focusable="false"
          >
            <defs>
              <radialGradient id="orbBg" cx="35%" cy="30%" r="70%">
                <stop offset="0%" stopColor="#c4b5fd" stopOpacity="0.45" />
                <stop offset="50%" stopColor="#4f46e5" stopOpacity="0.35" />
                <stop offset="100%" stopColor="#0f172a" stopOpacity="0.85" />
              </radialGradient>
              <linearGradient id="orbRing" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#a78bfa" />
                <stop offset="50%" stopColor="#818cf8" />
                <stop offset="100%" stopColor="#22d3ee" />
              </linearGradient>
              <linearGradient id="waveGrad1" x1="0%" y1="50%" x2="100%" y2="50%">
                <stop offset="0%" stopColor="#c084fc" />
                <stop offset="50%" stopColor="#818cf8" />
                <stop offset="100%" stopColor="#22d3ee" />
              </linearGradient>
              <clipPath id="orbClip">
                <circle cx="60" cy="60" r="52" />
              </clipPath>
            </defs>

            <circle
              cx="60"
              cy="60"
              r="52"
              fill="url(#orbBg)"
              stroke="url(#orbRing)"
              strokeWidth="2.2"
            />

            <g clipPath="url(#orbClip)">
              <path
                d="M 4 60 Q 26 28, 48 60 T 92 60 T 124 60"
                fill="none"
                stroke="url(#waveGrad1)"
                strokeWidth="2.5"
                strokeOpacity="0.95"
              />
              <path
                d="M -6 60 Q 22 88, 52 56 T 104 64 T 130 56"
                fill="none"
                stroke="#67e8f9"
                strokeWidth="2"
                strokeOpacity="0.7"
              />
              <path
                d="M 0 60 Q 32 42, 60 66 T 120 52"
                fill="none"
                stroke="#e879f9"
                strokeWidth="1.6"
                strokeOpacity="0.6"
              />
              <path
                d="M 8 60 Q 34 76, 62 46 T 118 66"
                fill="none"
                stroke="#a5b4fc"
                strokeWidth="1.2"
                strokeOpacity="0.55"
              />
            </g>
          </svg>
        </div>

        {/* Right Waveform Bars (indigo -> cyan) */}
        <div className="flex items-center justify-start gap-[3px] sm:gap-1 flex-1 h-16">
          {RIGHT_BARS.map((heightPct, idx) => (
            <span
              key={`r-${idx}`}
              className={cn(
                "w-[2.5px] sm:w-[3px] rounded-full bg-gradient-to-t from-cyan-500/80 via-teal-300 to-indigo-300 transition-all duration-300",
                isSpeaking && "origin-center"
              )}
              style={{
                height: `${Math.max(12, Math.round((heightPct / 100) * (isSpeaking ? 64 : 38)))}px`,
                animation: isSpeaking
                  ? `waveBarPulse ${0.55 + ((idx + 2) % 4) * 0.14}s ease-in-out ${idx * 0.05}s infinite`
                  : isConnecting
                    ? `waveBarPulse 1.4s ease-in-out ${idx * 0.08}s infinite`
                    : undefined,
                opacity: isSpeaking ? 0.95 : 0.55,
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

export default VoiceVisualizerOrb;
