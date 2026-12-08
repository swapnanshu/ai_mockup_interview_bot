"use client";

import React from "react";
import type { HireBarBand, ZoneEvaluation } from "@/lib/schemas/scoring";

interface ZoneOverviewChartProps {
  zoneScores: ZoneEvaluation[];
}

function getBandColors(band: HireBarBand | null): {
  barFill: string;
  pillClass: string;
  label: string;
} {
  switch (band) {
    case "Strong Hire":
      return {
        barFill: "#49de50",
        pillClass: "border-success-100/40 bg-success-100/15 text-success-100",
        label: "Strong Hire",
      };
    case "Meets Bar":
      return {
        barFill: "#cac5fe",
        pillClass: "border-primary-200/40 bg-primary-200/15 text-primary-200",
        label: "Meets Bar",
      };
    case "Borderline":
      return {
        barFill: "#fbbf24",
        pillClass: "border-amber-400/40 bg-amber-400/15 text-amber-300",
        label: "Borderline",
      };
    case "Below Bar":
      return {
        barFill: "#f75353",
        pillClass:
          "border-destructive-100/40 bg-destructive-100/15 text-destructive-100",
        label: "Below Bar",
      };
    default:
      return {
        barFill: "#7c86b8",
        pillClass: "border-light-800 bg-dark-300 text-light-400",
        label: "Not Evaluated",
      };
  }
}

export function ZoneOverviewChart({ zoneScores }: ZoneOverviewChartProps) {
  if (!zoneScores || zoneScores.length === 0) return null;

  return (
    <div
      className="rounded-2xl border border-light-800 bg-dark-300/60 p-4 sm:p-5 flex flex-col gap-4"
      aria-label="6-Zone Assessment Score Overview"
      data-testid="zone-overview-chart"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-light-100">
          6-Zone Score Overview
        </h2>
        <div
          className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-light-400"
          aria-hidden="true"
        >
          <span className="inline-flex items-center gap-1">
            <span className="size-2 rounded-full bg-success-100" />
            Strong Hire
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="size-2 rounded-full bg-primary-200" />
            Meets Bar
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="size-2 rounded-full bg-amber-400" />
            Borderline
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="size-2 rounded-full bg-destructive-100" />
            Below Bar
          </span>
        </div>
      </div>

      {/* Responsive pure-SVG horizontal bar breakdown */}
      <div className="flex flex-col gap-3" aria-hidden="true">
        {zoneScores.map((zone) => {
          const isEvaluated = typeof zone.score === "number";
          const clampedScore = isEvaluated
            ? Math.max(0, Math.min(100, zone.score as number))
            : 0;
          const colors = getBandColors(isEvaluated ? zone.band : null);

          return (
            <div key={zone.name} className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-light-100 break-words">
                  {zone.name}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono font-semibold text-white">
                    {isEvaluated ? `${clampedScore}/100` : "—"}
                  </span>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${colors.pillClass}`}
                  >
                    {colors.label}
                  </span>
                </div>
              </div>

              <svg
                viewBox="0 0 100 6"
                preserveAspectRatio="none"
                className="w-full h-2 rounded-full overflow-hidden"
                focusable="false"
              >
                <rect
                  x="0"
                  y="0"
                  width="100"
                  height="6"
                  rx="3"
                  fill="#24273a"
                />
                {/* Subtle 50% and 75% benchmark ticks */}
                <line
                  x1="50"
                  y1="0"
                  x2="50"
                  y2="6"
                  stroke="#363a52"
                  strokeWidth="0.4"
                />
                <line
                  x1="75"
                  y1="0"
                  x2="75"
                  y2="6"
                  stroke="#363a52"
                  strokeWidth="0.4"
                />
                {isEvaluated && clampedScore > 0 && (
                  <rect
                    x="0"
                    y="0"
                    width={clampedScore}
                    height="6"
                    rx="3"
                    fill={colors.barFill}
                  />
                )}
              </svg>
            </div>
          );
        })}
      </div>

      {/* Screen-reader accessible summary table */}
      <table className="sr-only">
        <caption>6-Zone Assessment Scores</caption>
        <thead>
          <tr>
            <th scope="col">Assessment Zone</th>
            <th scope="col">Score</th>
            <th scope="col">Hire-Bar Band</th>
          </tr>
        </thead>
        <tbody>
          {zoneScores.map((zone) => (
            <tr key={zone.name}>
              <td>{zone.name}</td>
              <td>
                {typeof zone.score === "number"
                  ? `${zone.score} out of 100`
                  : "Not Evaluated"}
              </td>
              <td>{zone.score !== null && zone.band ? zone.band : "Not Evaluated"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default ZoneOverviewChart;
