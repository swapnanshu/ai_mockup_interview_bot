"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, Quote, AlertCircle, Sparkles } from "lucide-react";

import type { HireBarBand, ZoneEvaluation } from "@/lib/schemas/scoring";

interface ZoneScoreCardProps {
  zone: ZoneEvaluation;
  activeTurnId?: string | null;
  onSelectQuote?: (turnId: string) => void;
}

function bandBadgeStyle(band: HireBarBand | null): string {
  switch (band) {
    case "Strong Hire":
      return "border-success-100/40 bg-success-100/15 text-success-100";
    case "Meets Bar":
      return "border-primary-200/40 bg-primary-200/15 text-primary-200";
    case "Borderline":
      return "border-amber-400/40 bg-amber-400/15 text-amber-300";
    case "Below Bar":
      return "border-destructive-100/40 bg-destructive-100/15 text-destructive-100";
    default:
      return "border-light-800 bg-dark-300 text-light-400";
  }
}

export default function ZoneScoreCard({
  zone,
  activeTurnId,
  onSelectQuote,
}: ZoneScoreCardProps) {
  const [rewriteOpen, setRewriteOpen] = useState(false);
  const isNotEvaluated = zone.score === null;

  return (
    <div className="rounded-2xl border border-light-800 bg-dark-200/70 p-5 flex flex-col gap-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-white">{zone.name}</h3>
          <p className="mt-1 text-sm text-light-100/90 leading-relaxed">
            {zone.summary}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isNotEvaluated ? (
            <span className="rounded-full border border-light-800 bg-dark-300 px-3 py-1 text-xs font-medium text-light-400">
              Not Evaluated
            </span>
          ) : (
            <>
              <span className="text-xl font-bold text-primary-200">
                {zone.score}
                <span className="text-xs font-normal text-light-400">/100</span>
              </span>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${bandBadgeStyle(
                  zone.band,
                )}`}
              >
                {zone.band}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Evidence Quotes */}
      {zone.evidenceQuotes.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-light-400">
            Verified Evidence Quotes
          </p>
          <div className="flex flex-col gap-2">
            {zone.evidenceQuotes.map((eq, idx) => {
              const isActive = activeTurnId === eq.turnId;
              return (
                <button
                  key={`${eq.turnId}-${idx}`}
                  type="button"
                  onClick={() => onSelectQuote?.(eq.turnId)}
                  className={`text-left rounded-xl border p-3 transition-colors ${
                    isActive
                      ? "border-primary-200 bg-primary-200/10"
                      : "border-light-800 bg-dark-300/70 hover:border-light-600"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        eq.polarity === "positive"
                          ? "bg-success-100/15 text-success-100"
                          : "bg-destructive-100/15 text-destructive-100"
                      }`}
                    >
                      <Quote className="size-3" />
                      {eq.polarity === "positive" ? "Positive Signal" : "Gap"}
                    </span>
                    <span className="rounded bg-dark-200 px-2 py-0.5 font-mono text-[11px] text-primary-200">
                      Jump to {eq.turnId}
                    </span>
                  </div>
                  <p className="text-sm italic text-white/95">
                    &ldquo;{eq.quote}&rdquo;
                  </p>
                  <p className="mt-1 text-xs text-light-400">{eq.note}</p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Missing Signals */}
      {zone.missingSignals.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-light-400">
            Missing Signals
          </p>
          <ul className="flex flex-col gap-1">
            {zone.missingSignals.map((signal, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2 text-xs text-light-100/90"
              >
                <AlertCircle className="size-3.5 text-amber-300 shrink-0 mt-0.5" />
                <span>{signal}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Collapsible Sample Rewrite */}
      {zone.sampleRewrite && (
        <div className="border-t border-light-800 pt-3">
          <button
            type="button"
            onClick={() => setRewriteOpen((prev) => !prev)}
            className="flex w-full items-center justify-between text-xs font-semibold text-primary-200 hover:text-primary-100"
          >
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="size-3.5" />
              Sample Stronger Answer Rewrite
            </span>
            {rewriteOpen ? (
              <ChevronUp className="size-4" />
            ) : (
              <ChevronDown className="size-4" />
            )}
          </button>
          {rewriteOpen && (
            <div className="mt-2 rounded-xl border border-primary-200/20 bg-dark-300/80 p-3 text-xs leading-relaxed text-light-100">
              {zone.sampleRewrite}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
