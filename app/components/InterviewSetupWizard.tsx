"use client";

import React, { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Briefcase,
  Compass,
  Sparkles,
  Clock,
  ShieldCheck,
  Loader2,
  Play,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiFetchError, apiFetch } from "@/lib/http/apiFetch";
import { toFriendlyError } from "@/lib/errors/userFriendlyError";
import type { CandidateProfile } from "@/lib/resume/parseResume";
import CandidateProfileCard from "./CandidateProfileCard";
import CuratedTrackGrid, {
  CURATED_TRACKS,
  DURATION_PRESETS,
  INTERVIEW_TYPE_OPTIONS,
  LEVEL_OPTIONS,
  type CuratedTrackDefinition,
  type DurationPreset,
  type InterviewType,
  type SeniorityLevel,
  type SetupMode,
  type TrackId,
} from "./CuratedTrackGrid";

interface InterviewSetupWizardProps {
  initialProfile: CandidateProfile | null;
  initialMode?: SetupMode;
  initialTrackId?: TrackId;
}

export default function InterviewSetupWizard({
  initialProfile,
  initialMode = "tailored",
  initialTrackId = "frontend",
}: InterviewSetupWizardProps) {
  const router = useRouter();
  const tailoredTabRef = useRef<HTMLButtonElement>(null);
  const curatedTabRef = useRef<HTMLButtonElement>(null);

  const initialTrack =
    CURATED_TRACKS.find((t) => t.id === initialTrackId) ?? CURATED_TRACKS[0];

  const [setupMode, setSetupMode] = useState<SetupMode>(initialMode);
  const [profile, setProfile] = useState<CandidateProfile | null>(
    initialProfile
  );
  const [useCandidateProfile, setUseCandidateProfile] = useState<boolean>(
    Boolean(initialProfile)
  );
  const [durationPreset, setDurationPreset] =
    useState<DurationPreset>("quick_drill");

  // Tailored Mode state
  const [jdText, setJdText] = useState("");
  const [tailoredRole, setTailoredRole] = useState("Software Engineer");
  const [tailoredLevel, setTailoredLevel] = useState<SeniorityLevel>("mid");
  const [tailoredType, setTailoredType] = useState<InterviewType>("mixed");
  const [tailoredTechInput, setTailoredTechInput] = useState(
    "TypeScript, React, Node.js"
  );
  const [hasInferred, setHasInferred] = useState(false);
  const [isParsingJd, setIsParsingJd] = useState(false);

  // Curated Mode state
  const [trackId, setTrackId] = useState<TrackId>(initialTrack.id);
  const [curatedLevel, setCuratedLevel] = useState<SeniorityLevel>("mid");
  const [curatedType, setCuratedType] = useState<InterviewType>(
    initialTrack.defaultInterviewType
  );

  const [isGenerating, setIsGenerating] = useState(false);

  const handleProfileChange = (next: CandidateProfile | null) => {
    setProfile(next);
    setUseCandidateProfile(Boolean(next));
  };

  const handleTrackChange = (track: CuratedTrackDefinition) => {
    setTrackId(track.id);
    setCuratedType(track.defaultInterviewType);
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const nextMode: SetupMode =
        setupMode === "tailored" ? "curated" : "tailored";
      setSetupMode(nextMode);
      (nextMode === "tailored" ? tailoredTabRef : curatedTabRef).current?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      setSetupMode("tailored");
      tailoredTabRef.current?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      setSetupMode("curated");
      curatedTabRef.current?.focus();
    }
  };

  const handleParseJd = async () => {
    const trimmed = jdText.trim();
    if (trimmed.length < 30) {
      toast.error("Paste at least 30 characters of a Job Description first.");
      return;
    }

    setIsParsingJd(true);
    try {
      const data = await apiFetch<{
        success?: boolean;
        inferred?: {
          role: string;
          level: SeniorityLevel;
          interviewType: InterviewType;
          techstack: string[];
        };
      }>("/api/interviews/parse-jd", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jdText: trimmed.slice(0, 8000) }),
        context: "api",
      });

      if (!data.success || !data.inferred) {
        const friendly = toFriendlyError(500, "api");
        toast.error(friendly.title, { description: friendly.message });
        return;
      }

      const { role, level, interviewType, techstack } = data.inferred;
      setTailoredRole(role);
      setTailoredLevel(level);
      setTailoredType(interviewType);
      setTailoredTechInput(techstack.join(", "));
      setHasInferred(true);
      toast.success(
        "Role, level, and stack detected. Adjust any chip below if needed."
      );
    } catch (err) {
      if (err instanceof ApiFetchError && err.status === 401) {
        return;
      }
      const friendly =
        err instanceof ApiFetchError
          ? err.friendly
          : toFriendlyError(err, "api");
      toast.error(friendly.title, { description: friendly.message });
    } finally {
      setIsParsingJd(false);
    }
  };

  const handleCreateAndStart = async () => {
    if (setupMode === "tailored" && jdText.trim().length < 30) {
      toast.error(
        "Please paste a Job Description (at least 30 characters) for Tailored Mode."
      );
      return;
    }

    if (setupMode === "tailored" && tailoredRole.trim().length < 2) {
      toast.error("Please enter a target role title.");
      return;
    }

    const selectedTrack =
      CURATED_TRACKS.find((t) => t.id === trackId) ?? CURATED_TRACKS[0];

    const techstack =
      setupMode === "tailored"
        ? tailoredTechInput
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean)
            .slice(0, 15)
        : selectedTrack.defaultTechstack;

    const payload =
      setupMode === "tailored"
        ? {
            setupMode: "tailored" as const,
            role: tailoredRole.trim(),
            level: tailoredLevel,
            interviewType: tailoredType,
            durationPreset,
            techstack,
            jdText: jdText.trim().slice(0, 8000),
            useCandidateProfile: Boolean(profile) && useCandidateProfile,
          }
        : {
            setupMode: "curated" as const,
            trackId: selectedTrack.id,
            role: selectedTrack.roleTitle,
            level: curatedLevel,
            interviewType: curatedType,
            durationPreset,
            techstack,
            useCandidateProfile: Boolean(profile) && useCandidateProfile,
          };

    setIsGenerating(true);
    try {
      const data = await apiFetch<{
        success?: boolean;
        interviewId?: string;
      }>("/api/interviews/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        context: "api",
      });

      if (!data.success || !data.interviewId) {
        const friendly = toFriendlyError(500, "api");
        toast.error(friendly.title, { description: friendly.message });
        return;
      }

      toast.success("Interview plan ready! Starting session...");
      router.push(`/interview/${data.interviewId}`);
    } catch (err) {
      if (err instanceof ApiFetchError && err.status === 401) {
        return;
      }
      const friendly =
        err instanceof ApiFetchError
          ? err.friendly
          : toFriendlyError(err, "api");
      toast.error(friendly.title, { description: friendly.message });
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Mode Switcher Tabs (ARIA tablist + responsive mobile grid) */}
      <div
        role="tablist"
        aria-label="Interview setup mode"
        className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto rounded-2xl sm:rounded-full border border-light-800 bg-dark-200 p-1 gap-1"
      >
        <button
          ref={tailoredTabRef}
          id="tab-tailored"
          type="button"
          role="tab"
          aria-selected={setupMode === "tailored"}
          aria-controls="panel-tailored"
          tabIndex={setupMode === "tailored" ? 0 : -1}
          onClick={() => setSetupMode("tailored")}
          onKeyDown={handleTabKeyDown}
          className={`flex items-center justify-center gap-2 rounded-xl sm:rounded-full px-3 sm:px-5 py-2.5 sm:py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            setupMode === "tailored"
              ? "bg-primary-200 text-dark-100"
              : "text-light-100 hover:text-white"
          }`}
        >
          <Briefcase className="size-4 shrink-0" aria-hidden="true" />
          <span className="truncate">Tailored (JD)</span>
        </button>
        <button
          ref={curatedTabRef}
          id="tab-curated"
          type="button"
          role="tab"
          aria-selected={setupMode === "curated"}
          aria-controls="panel-curated"
          tabIndex={setupMode === "curated" ? 0 : -1}
          onClick={() => setSetupMode("curated")}
          onKeyDown={handleTabKeyDown}
          className={`flex items-center justify-center gap-2 rounded-xl sm:rounded-full px-3 sm:px-5 py-2.5 sm:py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            setupMode === "curated"
              ? "bg-primary-200 text-dark-100"
              : "text-light-100 hover:text-white"
          }`}
        >
          <Compass className="size-4 shrink-0" aria-hidden="true" />
          <span className="truncate">Curated Tracks</span>
        </button>
      </div>

      {/* Mode Content */}
      {setupMode === "tailored" ? (
        <div
          id="panel-tailored"
          role="tabpanel"
          aria-labelledby="tab-tailored"
          className="space-y-6"
        >
          <div className="rounded-2xl border border-light-800 bg-dark-200/70 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <Label
                  htmlFor="jd-textarea"
                  className="text-base font-semibold text-white"
                >
                  Paste Job Description
                </Label>
                <p className="text-xs text-light-400 mt-0.5">
                  We will tailor your Competency Modules and probe angles to
                  this role.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleParseJd}
                disabled={isParsingJd || jdText.trim().length < 30}
                className="border-primary-200/40 bg-primary-200/10 text-primary-200 hover:bg-primary-200/20 min-h-9"
              >
                {isParsingJd ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="size-3.5" aria-hidden="true" />
                )}
                {isParsingJd ? "Detecting..." : "Auto-Detect Role & Stack"}
              </Button>
            </div>

            <textarea
              id="jd-textarea"
              rows={6}
              maxLength={8000}
              value={jdText}
              onChange={(e) => setJdText(e.target.value)}
              placeholder="Paste the job description, required skills, and responsibilities here..."
              className="w-full rounded-xl border border-light-800 bg-dark-300 px-4 py-3 text-sm text-white placeholder:text-light-400 focus:border-primary-200"
            />
            <div className="flex flex-wrap justify-between gap-2 text-xs text-light-400">
              <span>
                {hasInferred
                  ? "Auto-inferred settings applied below — click any chip to override."
                  : "Tip: Click Auto-Detect after pasting to prefill role, level, and tech stack."}
              </span>
              <span>{jdText.length.toLocaleString()} / 8,000</span>
            </div>

            {/* Overridable Chips */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-light-800/70">
              <div className="space-y-1.5">
                <Label
                  htmlFor="tailored-role"
                  className="text-xs text-light-400"
                >
                  Target Role
                </Label>
                <Input
                  id="tailored-role"
                  value={tailoredRole}
                  onChange={(e) => setTailoredRole(e.target.value)}
                  placeholder="e.g. Senior Backend Engineer"
                  className="bg-dark-300 border-light-800 text-white"
                />
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="tailored-tech"
                  className="text-xs text-light-400"
                >
                  Key Tech Stack (comma-separated)
                </Label>
                <Input
                  id="tailored-tech"
                  value={tailoredTechInput}
                  onChange={(e) => setTailoredTechInput(e.target.value)}
                  placeholder="React, TypeScript, PostgreSQL"
                  className="bg-dark-300 border-light-800 text-white"
                />
              </div>

              <fieldset className="space-y-2 border-0 p-0 m-0">
                <legend className="text-xs text-light-400 mb-1.5">
                  Seniority Level
                </legend>
                <div className="flex flex-wrap gap-2">
                  {LEVEL_OPTIONS.map((lvl) => {
                    const active = tailoredLevel === lvl.value;
                    return (
                      <button
                        key={lvl.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setTailoredLevel(lvl.value)}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                          active
                            ? "border-primary-200 bg-primary-200 text-dark-100"
                            : "border-light-800 bg-dark-300 text-light-100 hover:border-light-600"
                        }`}
                      >
                        {lvl.label} ({lvl.hint})
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <fieldset className="space-y-2 border-0 p-0 m-0">
                <legend className="text-xs text-light-400 mb-1.5">
                  Interview Type
                </legend>
                <div className="flex flex-wrap gap-2">
                  {INTERVIEW_TYPE_OPTIONS.map((opt) => {
                    const active = tailoredType === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setTailoredType(opt.value)}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                          active
                            ? "border-primary-200 bg-primary-200 text-dark-100"
                            : "border-light-800 bg-dark-300 text-light-100 hover:border-light-600"
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            </div>
          </div>

          <CandidateProfileCard
            initialProfile={profile}
            onProfileChange={handleProfileChange}
          />
        </div>
      ) : (
        <div
          id="panel-curated"
          role="tabpanel"
          aria-labelledby="tab-curated"
          className="space-y-6"
        >
          <div className="rounded-2xl border border-light-800 bg-dark-200/70 p-4 sm:p-5">
            <CuratedTrackGrid
              mode="select"
              selectedTrackId={trackId}
              selectedLevel={curatedLevel}
              selectedInterviewType={curatedType}
              onTrackChange={handleTrackChange}
              onLevelChange={setCuratedLevel}
              onInterviewTypeChange={setCuratedType}
            />
          </div>

          <CandidateProfileCard
            initialProfile={profile}
            onProfileChange={handleProfileChange}
          />
        </div>
      )}

      {/* Duration Preset & Profile Toggle */}
      <fieldset className="rounded-2xl border border-light-800 bg-dark-200/70 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <legend className="text-sm font-semibold text-white flex items-center gap-2">
              <Clock className="size-4 text-primary-200" aria-hidden="true" />
              Duration Preset
            </legend>
            <p className="text-xs text-light-400 mt-0.5">
              Structured Competency Modules keep pacing tight and predictable.
            </p>
          </div>

          {profile && (
            <label className="flex items-center gap-2 text-xs text-light-100 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={useCandidateProfile}
                onChange={(e) => setUseCandidateProfile(e.target.checked)}
                className="accent-primary-200 size-4"
              />
              Personalize questions with my Candidate Profile
            </label>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {DURATION_PRESETS.map((preset) => {
            const active = durationPreset === preset.value;
            return (
              <button
                key={preset.value}
                type="button"
                aria-pressed={active}
                onClick={() => setDurationPreset(preset.value)}
                className={`text-left rounded-xl border p-4 transition-all cursor-pointer ${
                  active
                    ? "border-primary-200 bg-primary-200/10"
                    : "border-light-800 bg-dark-300/70 hover:border-light-600"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-white">
                    {preset.label}
                  </span>
                  <span className="text-xs font-medium text-primary-200">
                    {preset.durationLabel}
                  </span>
                </div>
                <p className="text-xs text-light-400 mt-1">
                  {preset.modulesLabel} with adaptive follow-up probing
                </p>
              </button>
            );
          })}
        </div>
      </fieldset>

      {/* Privacy Notice & Submit */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-light-800 bg-dark-200/50 px-4 sm:px-5 py-4">
        <div className="flex items-start gap-2.5 text-xs text-light-400 max-w-xl">
          <ShieldCheck
            className="size-4 text-primary-200 shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <span>
            Private to your account. Resumes are parsed in memory with zero raw
            file storage; voice &amp; AI run on free-tier providers (please
            avoid pasting sensitive secrets or PII beyond your resume).
          </span>
        </div>

        <Button
          type="button"
          className="btn-primary min-h-11 px-6 shrink-0 w-full sm:w-fit"
          onClick={handleCreateAndStart}
          disabled={isGenerating}
        >
          {isGenerating ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Generating Interview Plan...
            </>
          ) : (
            <>
              <Play className="size-4" aria-hidden="true" />
              Create &amp; Start Interview
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
