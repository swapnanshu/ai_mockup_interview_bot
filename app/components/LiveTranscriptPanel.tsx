"use client";

import React, { useEffect, useRef } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";

export interface LiveTranscriptEntry {
  id: string;
  role: "user" | "assistant";
  content: string;
  isFinal: boolean;
  timestampLabel: string;
}

interface LiveTranscriptPanelProps {
  entries: LiveTranscriptEntry[];
  userName: string;
  isLive: boolean;
  /** Collapsible on mobile/tablet; always open in lg+ sidebar */
  expanded: boolean;
  onToggleExpanded: () => void;
  moduleSummary?: string;
  className?: string;
}

export function LiveTranscriptPanel({
  entries,
  userName,
  isLive,
  expanded,
  onToggleExpanded,
  moduleSummary,
  className,
}: LiveTranscriptPanelProps) {
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (entries.length > 0) {
      endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [entries]);

  return (
    <aside
      aria-label="Live Transcript"
      data-testid="live-transcript-panel"
      className={cn(
        "rounded-2xl border border-white/10 bg-[#0E1018]/90 backdrop-blur-sm flex flex-col overflow-hidden",
        className
      )}
    >
      {/* Header Row */}
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={cn(
              "size-2 rounded-full shrink-0",
              isLive ? "bg-emerald-400 animate-pulse" : "bg-light-600"
            )}
            aria-hidden="true"
          />
          <h2 className="text-xs font-semibold uppercase tracking-wider text-white truncate">
            Live Transcript
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {moduleSummary && (
            <span className="hidden sm:inline lg:hidden text-[11px] text-light-400">
              {moduleSummary}
            </span>
          )}
          <button
            type="button"
            onClick={onToggleExpanded}
            aria-expanded={expanded}
            aria-label={
              expanded ? "Collapse live transcript" : "Expand live transcript"
            }
            className="lg:hidden inline-flex items-center justify-center size-7 rounded-lg text-light-400 hover:text-white hover:bg-white/5 cursor-pointer"
          >
            {expanded ? (
              <ChevronUp className="size-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="size-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Scrollable Transcript Feed (always visible on lg+, collapsible on < lg) */}
      <div
        aria-live="polite"
        className={cn(
          "flex-1 overflow-y-auto px-4 py-3.5 space-y-3.5",
          expanded ? "block max-h-[210px] sm:max-h-[220px] lg:max-h-none" : "hidden lg:block"
        )}
      >
        {entries.length === 0 ? (
          <div className="h-full min-h-[96px] lg:min-h-[240px] flex flex-col items-center justify-center text-center gap-1.5 px-2">
            <p className="text-xs font-medium text-light-100">
              {isLive
                ? "Listening for conversation…"
                : "Transcript ready"}
            </p>
            <p className="text-xs text-light-400 leading-relaxed max-w-[240px]">
              {isLive
                ? "Real-time turns from you and the AI interviewer will stream here."
                : "Click Start Interview to begin. Live captions and timestamps will appear here."}
            </p>
          </div>
        ) : (
          entries.map((entry) => {
            const isUser = entry.role === "user";
            return (
              <div key={entry.id} className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-[11px] font-semibold border",
                      isUser
                        ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-300"
                        : "border-violet-400/35 bg-violet-500/15 text-violet-200"
                    )}
                  >
                    {isUser ? userName || "Candidate" : "AI Interviewer"}
                  </span>
                  <span className="font-mono text-[11px] text-light-400">
                    {entry.timestampLabel}
                  </span>
                </div>
                <p
                  className={cn(
                    "text-xs sm:text-[13px] leading-relaxed text-light-100 break-words",
                    !entry.isFinal && "opacity-80"
                  )}
                >
                  <span className="font-semibold text-white mr-1">
                    {isUser ? "[Candidate]:" : "[AI]:"}
                  </span>
                  {entry.content}
                </p>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>
    </aside>
  );
}

export default LiveTranscriptPanel;
