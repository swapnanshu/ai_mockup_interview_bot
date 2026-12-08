"use client";

import React from "react";
import Link from "next/link";
import { Code2, Server, Layers, Network, MessageSquare, ArrowRight } from "lucide-react";

export type SetupMode = "tailored" | "curated";
export type InterviewType = "technical" | "behavioral" | "mixed";
export type SeniorityLevel = "entry" | "mid" | "senior";
export type DurationPreset = "quick_drill" | "full_mock";
export type TrackId =
  | "frontend"
  | "backend"
  | "fullstack"
  | "system_design"
  | "behavioral";

export interface CuratedTrackDefinition {
  id: TrackId;
  label: string;
  roleTitle: string;
  description: string;
  defaultInterviewType: InterviewType;
  defaultTechstack: string[];
}

export const CURATED_TRACKS: CuratedTrackDefinition[] = [
  {
    id: "frontend",
    label: "Frontend",
    roleTitle: "Frontend Engineer",
    description: "UI architecture, state management, browser performance, and accessibility.",
    defaultInterviewType: "technical",
    defaultTechstack: ["React", "TypeScript", "Next.js", "CSS"],
  },
  {
    id: "backend",
    label: "Backend",
    roleTitle: "Backend Engineer",
    description: "APIs, databases, concurrency, caching, reliability, and security.",
    defaultInterviewType: "technical",
    defaultTechstack: ["Node.js", "PostgreSQL", "Redis", "REST APIs"],
  },
  {
    id: "fullstack",
    label: "Full-Stack",
    roleTitle: "Full-Stack Engineer",
    description: "End-to-end product delivery across frontend, APIs, data modeling, and deployment.",
    defaultInterviewType: "mixed",
    defaultTechstack: ["TypeScript", "React", "Node.js", "PostgreSQL"],
  },
  {
    id: "system_design",
    label: "System Design",
    roleTitle: "Software Engineer (System Design)",
    description: "Scalable distributed systems, data partitioning, bottlenecks, and trade-offs.",
    defaultInterviewType: "technical",
    defaultTechstack: ["Distributed Systems", "Caching", "Queues", "Databases"],
  },
  {
    id: "behavioral",
    label: "Behavioral",
    roleTitle: "Software Engineer (Behavioral)",
    description: "STAR storytelling, ownership, conflict resolution, and cross-team leadership.",
    defaultInterviewType: "behavioral",
    defaultTechstack: ["Leadership", "Ownership", "Collaboration"],
  },
];

export const LEVEL_OPTIONS: Array<{ value: SeniorityLevel; label: string; hint: string }> = [
  { value: "entry", label: "Entry", hint: "0–2 yrs" },
  { value: "mid", label: "Mid", hint: "2–5 yrs" },
  { value: "senior", label: "Senior", hint: "5+ yrs" },
];

export const INTERVIEW_TYPE_OPTIONS: Array<{ value: InterviewType; label: string }> = [
  { value: "technical", label: "Technical" },
  { value: "behavioral", label: "Behavioral" },
  { value: "mixed", label: "Mixed" },
];

export const DURATION_PRESETS: Array<{
  value: DurationPreset;
  label: string;
  durationLabel: string;
  modulesLabel: string;
}> = [
  {
    value: "quick_drill",
    label: "Quick Drill",
    durationLabel: "~8 min",
    modulesLabel: "2–3 modules",
  },
  {
    value: "full_mock",
    label: "Full Mock",
    durationLabel: "~15 min",
    modulesLabel: "4–5 modules",
  },
];

const TRACK_ICONS: Record<TrackId, React.ComponentType<{ className?: string }>> = {
  frontend: Code2,
  backend: Server,
  fullstack: Layers,
  system_design: Network,
  behavioral: MessageSquare,
};

interface CuratedTrackGridSelectProps {
  mode?: "select";
  selectedTrackId: TrackId;
  selectedLevel: SeniorityLevel;
  selectedInterviewType: InterviewType;
  onTrackChange: (track: CuratedTrackDefinition) => void;
  onLevelChange: (level: SeniorityLevel) => void;
  onInterviewTypeChange: (type: InterviewType) => void;
}

interface CuratedTrackGridQuickLaunchProps {
  mode: "quick-launch";
}

type CuratedTrackGridProps =
  | CuratedTrackGridSelectProps
  | CuratedTrackGridQuickLaunchProps;

export default function CuratedTrackGrid(props: CuratedTrackGridProps) {
  if (props.mode === "quick-launch") {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {CURATED_TRACKS.map((track) => {
          const Icon = TRACK_ICONS[track.id];
          return (
            <Link
              key={track.id}
              href={`/interview?mode=curated&track=${track.id}`}
              className="group rounded-2xl border border-light-800 bg-dark-200/70 p-5 transition-all hover:border-primary-200/60 hover:bg-dark-200 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="rounded-lg bg-primary-200/15 p-2 text-primary-200">
                      <Icon className="size-4" />
                    </span>
                    <h3 className="text-lg font-semibold text-white">{track.label}</h3>
                  </div>
                  <ArrowRight className="size-4 text-light-400 transition-transform group-hover:translate-x-1 group-hover:text-primary-200" />
                </div>
                <p className="text-sm text-light-100/80 leading-relaxed">
                  {track.description}
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {track.defaultTechstack.slice(0, 3).map((tech) => (
                  <span
                    key={tech}
                    className="rounded-md bg-dark-300 px-2 py-0.5 text-xs text-light-400"
                  >
                    {tech}
                  </span>
                ))}
              </div>
            </Link>
          );
        })}
      </div>
    );
  }

  const {
    selectedTrackId,
    selectedLevel,
    selectedInterviewType,
    onTrackChange,
    onLevelChange,
    onInterviewTypeChange,
  } = props;

  return (
    <div className="space-y-6">
      <div className="space-y-2.5">
        <p className="text-sm font-medium text-light-100">1. Choose Role Track</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {CURATED_TRACKS.map((track) => {
            const Icon = TRACK_ICONS[track.id];
            const isSelected = selectedTrackId === track.id;
            return (
              <button
                key={track.id}
                type="button"
                onClick={() => onTrackChange(track)}
                className={`text-left rounded-xl border p-4 transition-all cursor-pointer ${
                  isSelected
                    ? "border-primary-200 bg-primary-200/10"
                    : "border-light-800 bg-dark-200/70 hover:border-light-600"
                }`}
              >
                <div className="flex items-center gap-2 mb-1.5">
                  <Icon
                    className={`size-4 ${
                      isSelected ? "text-primary-200" : "text-light-400"
                    }`}
                  />
                  <span className="font-semibold text-white text-sm">
                    {track.label}
                  </span>
                </div>
                <p className="text-xs text-light-400 leading-relaxed">
                  {track.description}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="space-y-2">
          <p className="text-sm font-medium text-light-100">2. Seniority Level</p>
          <div className="flex flex-wrap gap-2">
            {LEVEL_OPTIONS.map((lvl) => {
              const active = selectedLevel === lvl.value;
              return (
                <button
                  key={lvl.value}
                  type="button"
                  onClick={() => onLevelChange(lvl.value)}
                  className={`rounded-full px-4 py-1.5 text-sm font-medium border transition-colors cursor-pointer ${
                    active
                      ? "border-primary-200 bg-primary-200 text-dark-100"
                      : "border-light-800 bg-dark-200 text-light-100 hover:border-light-600"
                  }`}
                >
                  {lvl.label}{" "}
                  <span className={active ? "text-dark-200/80 text-xs" : "text-light-400 text-xs"}>
                    ({lvl.hint})
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium text-light-100">3. Interview Focus</p>
          <div className="flex flex-wrap gap-2">
            {INTERVIEW_TYPE_OPTIONS.map((opt) => {
              const active = selectedInterviewType === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onInterviewTypeChange(opt.value)}
                  className={`rounded-full px-4 py-1.5 text-sm font-medium border transition-colors cursor-pointer ${
                    active
                      ? "border-primary-200 bg-primary-200 text-dark-100"
                      : "border-light-800 bg-dark-200 text-light-100 hover:border-light-600"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
