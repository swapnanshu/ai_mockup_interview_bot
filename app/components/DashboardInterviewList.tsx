"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Search, SlidersHorizontal } from "lucide-react";

import InterviewCard, {
  type InterviewAttemptSummary,
} from "@/app/components/InterviewCard";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface DashboardInterviewItem {
  id: string;
  role: string;
  type: string;
  techstack: string[];
  createdAt?: string;
  setupMode?: "tailored" | "curated";
  trackId?: string;
  durationPreset?: "quick_drill" | "full_mock";
  interviewType?: "technical" | "behavioral" | "mixed";
  level?: string;
  attemptCount: number;
  latestAttempt: InterviewAttemptSummary | null;
}

type FilterKey = "all" | "tailored" | "curated" | "completed" | "not_started";

const FILTER_OPTIONS: Array<{ key: FilterKey; label: string }> = [
  { key: "all", label: "All" },
  { key: "tailored", label: "Tailored" },
  { key: "curated", label: "Curated" },
  { key: "completed", label: "Completed" },
  { key: "not_started", label: "Not Started" },
];

interface DashboardInterviewListProps {
  interviews: DashboardInterviewItem[];
}

export function DashboardInterviewList({
  interviews,
}: DashboardInterviewListProps) {
  const [activeFilter, setActiveFilter] = useState<FilterKey>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const counts = useMemo(() => {
    let tailored = 0;
    let curated = 0;
    let completed = 0;
    let notStarted = 0;

    for (const item of interviews) {
      if (item.setupMode === "tailored") tailored += 1;
      if (item.setupMode === "curated") curated += 1;
      if (item.latestAttempt?.feedback) {
        completed += 1;
      } else {
        notStarted += 1;
      }
    }

    return {
      all: interviews.length,
      tailored,
      curated,
      completed,
      not_started: notStarted,
    };
  }, [interviews]);

  const filtered = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return interviews.filter((item) => {
      if (activeFilter === "tailored" && item.setupMode !== "tailored") {
        return false;
      }
      if (activeFilter === "curated" && item.setupMode !== "curated") {
        return false;
      }
      if (activeFilter === "completed" && !item.latestAttempt?.feedback) {
        return false;
      }
      if (activeFilter === "not_started" && Boolean(item.latestAttempt?.feedback)) {
        return false;
      }

      if (!query) return true;

      const haystack = [
        item.role,
        item.level ?? "",
        item.interviewType ?? item.type,
        ...item.techstack,
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(query);
    });
  }, [interviews, activeFilter, searchQuery]);

  if (interviews.length === 0) {
    return (
      <div className="rounded-2xl border border-light-800 bg-dark-200/50 p-8 text-center flex flex-col items-center gap-4">
        <p className="text-base text-light-100 max-w-md">
          You don&apos;t have any interviews yet. Create a tailored session from a
          job description or launch a curated role track below.
        </p>
        <Button asChild className="btn-primary">
          <Link href="/interview">Create Mock Interview</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Filter interviews"
        >
          {FILTER_OPTIONS.map((opt) => {
            const isActive = activeFilter === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                aria-pressed={isActive}
                onClick={() => setActiveFilter(opt.key)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                  isActive
                    ? "border-primary-200/40 bg-primary-200/15 text-primary-100"
                    : "border-light-800 bg-dark-200/60 text-light-400 hover:text-light-100 hover:border-light-600"
                )}
              >
                <span>{opt.label}</span>
                <span className="text-[11px] opacity-80">
                  {counts[opt.key]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search
            className="size-4 text-light-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search role or tech..."
            aria-label="Search your interviews"
            className="w-full rounded-full border border-light-800 bg-dark-200/80 pl-9 pr-4 py-2 text-sm text-light-100 placeholder:text-light-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-200"
          />
        </div>
      </div>

      {/* Results Grid or Empty Filter State */}
      {filtered.length > 0 ? (
        <div className="interviews-section">
          {filtered.map((interview) => (
            <InterviewCard
              key={interview.id}
              id={interview.id}
              role={interview.role}
              type={interview.interviewType || interview.type}
              techstack={interview.techstack}
              createdAt={interview.createdAt}
              setupMode={interview.setupMode}
              trackId={interview.trackId}
              durationPreset={interview.durationPreset}
              interviewType={interview.interviewType}
              level={interview.level}
              attemptCount={interview.attemptCount}
              latestAttempt={interview.latestAttempt}
            />
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-light-800 bg-dark-200/50 p-8 text-center flex flex-col items-center gap-3">
          <SlidersHorizontal
            className="size-6 text-light-400"
            aria-hidden="true"
          />
          <p className="text-sm text-light-100">
            No interviews match your current filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setActiveFilter("all");
              setSearchQuery("");
            }}
            className="text-xs font-semibold text-primary-200 hover:underline cursor-pointer"
          >
            Clear filters
          </button>
        </div>
      )}
    </div>
  );
}

export default DashboardInterviewList;
