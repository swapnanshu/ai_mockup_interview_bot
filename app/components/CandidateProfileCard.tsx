"use client";

import React, { useRef, useState } from "react";
import {
  FileText,
  Pencil,
  Trash2,
  Upload,
  X,
  Check,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiFetchError, apiFetch } from "@/lib/http/apiFetch";
import { toFriendlyError } from "@/lib/errors/userFriendlyError";
import type { CandidateProfile } from "@/lib/resume/parseResume";

const MAX_CLIENT_FILE_BYTES = 2 * 1024 * 1024;

interface CandidateProfileCardProps {
  initialProfile: CandidateProfile | null;
  onProfileChange?: (profile: CandidateProfile | null) => void;
}

export default function CandidateProfileCard({
  initialProfile,
  onProfileChange,
}: CandidateProfileCardProps) {
  const [profile, setProfile] = useState<CandidateProfile | null>(
    initialProfile
  );
  const [isUploading, setIsUploading] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [showPasteInput, setShowPasteInput] = useState(false);
  const [pastedText, setPastedText] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [showAllSkills, setShowAllSkills] = useState(false);

  // Edit form state
  const [editHeadline, setEditHeadline] = useState("");
  const [editYears, setEditYears] = useState("");
  const [editSkills, setEditSkills] = useState("");
  const [editExperience, setEditExperience] = useState("");
  const [editProjects, setEditProjects] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);

  const updateProfileState = (next: CandidateProfile | null) => {
    setProfile(next);
    onProfileChange?.(next);
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    setErrorMsg(null);

    if (file.size > MAX_CLIENT_FILE_BYTES) {
      const friendly = toFriendlyError(413, "upload");
      setErrorMsg(friendly.message);
      toast.error(friendly.title, { description: friendly.message });
      return;
    }

    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const data = await apiFetch<{
        success?: boolean;
        candidateProfile?: CandidateProfile;
      }>("/api/profile/resume", {
        method: "POST",
        body: formData,
        context: "upload",
      });

      if (!data.success || !data.candidateProfile) {
        const friendly = toFriendlyError(422, "upload");
        setErrorMsg(friendly.message);
        setShowPasteInput(true);
        toast.error(friendly.title, { description: friendly.message });
        return;
      }

      updateProfileState(data.candidateProfile);
      setShowPasteInput(false);
      setPastedText("");
      toast.success("Candidate profile saved from resume.");
    } catch (err) {
      if (err instanceof ApiFetchError && err.status === 401) {
        return;
      }
      if (err instanceof ApiFetchError && err.status === 422) {
        setShowPasteInput(true);
      }
      const friendly =
        err instanceof ApiFetchError
          ? err.friendly
          : toFriendlyError(err, "upload");
      setErrorMsg(friendly.message);
      toast.error(friendly.title, { description: friendly.message });
    } finally {
      setIsUploading(false);
    }
  };

  const handlePasteSubmit = async () => {
    setErrorMsg(null);
    if (pastedText.trim().length < 50) {
      setErrorMsg("Please paste at least 50 characters of your resume.");
      return;
    }

    setIsUploading(true);
    try {
      const data = await apiFetch<{
        success?: boolean;
        candidateProfile?: CandidateProfile;
      }>("/api/profile/resume", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pastedText }),
        context: "upload",
      });

      if (!data.success || !data.candidateProfile) {
        const friendly = toFriendlyError(422, "upload");
        setErrorMsg(friendly.message);
        toast.error(friendly.title, { description: friendly.message });
        return;
      }

      updateProfileState(data.candidateProfile);
      setShowPasteInput(false);
      setPastedText("");
      toast.success("Candidate profile saved.");
    } catch (err) {
      if (err instanceof ApiFetchError && err.status === 401) {
        return;
      }
      const friendly =
        err instanceof ApiFetchError
          ? err.friendly
          : toFriendlyError(err, "upload");
      setErrorMsg(friendly.message);
      toast.error(friendly.title, { description: friendly.message });
    } finally {
      setIsUploading(false);
    }
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    setErrorMsg(null);
    try {
      const data = await apiFetch<{ success?: boolean }>(
        "/api/profile/resume",
        {
          method: "DELETE",
          context: "api",
        }
      );

      if (!data.success) {
        const friendly = toFriendlyError(500, "api");
        toast.error(friendly.title, { description: friendly.message });
        return;
      }

      updateProfileState(null);
      setIsEditing(false);
      setConfirmingDelete(false);
      toast.success("Candidate profile deleted.");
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
      setIsDeleting(false);
    }
  };

  const startEditing = () => {
    if (!profile) return;
    setConfirmingDelete(false);
    setEditHeadline(profile.headline);
    setEditYears(
      typeof profile.yearsExperience === "number"
        ? String(profile.yearsExperience)
        : ""
    );
    setEditSkills(profile.skills.join(", "));
    setEditExperience(profile.experienceSummary.join("\n"));
    setEditProjects(profile.projectsSummary.join("\n"));
    setIsEditing(true);
  };

  const handleSaveEdit = async () => {
    if (!editHeadline.trim()) {
      toast.error("Headline cannot be empty.");
      return;
    }

    const parsedYears =
      editYears.trim() === "" ? null : Number.parseFloat(editYears.trim());
    if (
      parsedYears !== null &&
      (Number.isNaN(parsedYears) || parsedYears < 0 || parsedYears > 60)
    ) {
      toast.error("Years of experience must be between 0 and 60.");
      return;
    }

    const skills = editSkills
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 30);

    const experienceSummary = editExperience
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 8);

    const projectsSummary = editProjects
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 6);

    setIsSavingEdit(true);
    try {
      const data = await apiFetch<{
        success?: boolean;
        candidateProfile?: CandidateProfile;
      }>("/api/profile/resume", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          headline: editHeadline.trim(),
          yearsExperience: parsedYears,
          skills,
          experienceSummary,
          projectsSummary,
        }),
        context: "api",
      });

      if (!data.success || !data.candidateProfile) {
        const friendly = toFriendlyError(500, "api");
        toast.error(friendly.title, { description: friendly.message });
        return;
      }

      updateProfileState(data.candidateProfile);
      setIsEditing(false);
      toast.success("Candidate profile updated.");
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
      setIsSavingEdit(false);
    }
  };

  return (
    <div className="rounded-2xl border border-light-800 bg-dark-200/70 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-white flex items-center gap-2">
            <FileText
              className="size-4 text-primary-200 shrink-0"
              aria-hidden="true"
            />
            Candidate Profile (Optional Resume)
          </h3>
          <p className="text-xs text-light-400 mt-0.5">
            Parsed in memory only — no raw PDF/DOCX files are stored. Reusable
            across interviews.
          </p>
        </div>

        {profile && !isEditing && (
          <div className="flex flex-wrap items-center gap-2">
            {confirmingDelete ? (
              <div
                role="alertdialog"
                aria-label="Confirm deleting saved candidate profile"
                className="flex items-center gap-2 rounded-full border border-destructive-100/40 bg-destructive-100/10 px-3 py-1"
              >
                <span className="text-xs text-light-100">Delete profile?</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirmingDelete(false)}
                  disabled={isDeleting}
                  className="h-7 px-2.5 text-xs"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={handleDelete}
                  disabled={isDeleting}
                  className="h-7 px-2.5 text-xs"
                >
                  {isDeleting ? (
                    <Loader2
                      className="size-3.5 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    "Confirm"
                  )}
                </Button>
              </div>
            ) : (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={startEditing}
                  className="border-light-800 bg-dark-300 text-light-100 hover:bg-dark-300/80"
                >
                  <Pencil className="size-3.5" aria-hidden="true" />
                  Edit
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => setConfirmingDelete(true)}
                  disabled={isDeleting}
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                  Delete
                </Button>
              </>
            )}
          </div>
        )}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive-100/40 bg-destructive-100/10 p-3 text-xs text-destructive-100"
        >
          <AlertCircle
            className="size-4 shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <span>{errorMsg}</span>
        </div>
      )}

      {profile && isEditing ? (
        <div className="space-y-3 pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2 space-y-1.5">
              <Label htmlFor="profile-headline">Headline</Label>
              <Input
                id="profile-headline"
                value={editHeadline}
                onChange={(e) => setEditHeadline(e.target.value)}
                className="bg-dark-300 border-light-800 text-white"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="profile-years">Years Experience</Label>
              <Input
                id="profile-years"
                type="number"
                min={0}
                max={60}
                step="0.5"
                value={editYears}
                onChange={(e) => setEditYears(e.target.value)}
                className="bg-dark-300 border-light-800 text-white"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="profile-skills">Skills (comma-separated)</Label>
            <Input
              id="profile-skills"
              value={editSkills}
              onChange={(e) => setEditSkills(e.target.value)}
              className="bg-dark-300 border-light-800 text-white"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="profile-experience">
              Experience Highlights (one per line, max 8)
            </Label>
            <textarea
              id="profile-experience"
              rows={4}
              value={editExperience}
              onChange={(e) => setEditExperience(e.target.value)}
              className="w-full rounded-md border border-light-800 bg-dark-300 px-3 py-2 text-sm text-white focus:border-primary-200"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="profile-projects">
              Projects Summary (one per line, max 6)
            </Label>
            <textarea
              id="profile-projects"
              rows={3}
              value={editProjects}
              onChange={(e) => setEditProjects(e.target.value)}
              className="w-full rounded-md border border-light-800 bg-dark-300 px-3 py-2 text-sm text-white focus:border-primary-200"
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setIsEditing(false)}
              disabled={isSavingEdit}
            >
              <X className="size-3.5" aria-hidden="true" />
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              className="btn-primary"
              onClick={handleSaveEdit}
              disabled={isSavingEdit}
            >
              {isSavingEdit ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Check className="size-3.5" aria-hidden="true" />
              )}
              Save Changes
            </Button>
          </div>
        </div>
      ) : profile ? (
        <div className="space-y-3 rounded-xl bg-dark-300/70 p-4 border border-light-800/70">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium text-white text-sm">{profile.headline}</p>
            <div className="flex items-center gap-2 text-xs">
              {typeof profile.yearsExperience === "number" && (
                <span className="rounded-full bg-primary-200/15 px-2.5 py-0.5 text-primary-200">
                  {profile.yearsExperience} yrs exp
                </span>
              )}
              <span className="rounded-full bg-dark-200 px-2.5 py-0.5 text-light-400 uppercase">
                {profile.sourceType}
              </span>
            </div>
          </div>

          {profile.skills.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {(showAllSkills
                ? profile.skills
                : profile.skills.slice(0, 14)
              ).map((skill) => (
                <span
                  key={skill}
                  className="rounded-md bg-dark-200 px-2 py-0.5 text-xs text-light-100 border border-light-800/60"
                >
                  {skill}
                </span>
              ))}
              {profile.skills.length > 14 && (
                <button
                  type="button"
                  onClick={() => setShowAllSkills((prev) => !prev)}
                  className="text-xs text-primary-200 hover:underline self-center cursor-pointer px-1"
                >
                  {showAllSkills
                    ? "Show fewer"
                    : `+${profile.skills.length - 14} more`}
                </button>
              )}
            </div>
          )}

          {profile.experienceSummary.length > 0 && (
            <div>
              <p className="text-xs font-medium text-light-400 mb-1">
                Experience
              </p>
              <ul className="space-y-1 text-xs text-light-100">
                {profile.experienceSummary.map((item, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {profile.projectsSummary.length > 0 && (
            <div>
              <p className="text-xs font-medium text-light-400 mb-1">
                Projects
              </p>
              <ul className="space-y-1 text-xs text-light-100">
                {profile.projectsSummary.map((item, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="pt-1 flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading}
              className="border-light-800 bg-dark-200 text-xs text-light-100"
            >
              {isUploading ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Upload className="size-3.5" aria-hidden="true" />
              )}
              Replace Resume (PDF/DOCX)
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowPasteInput((prev) => !prev)}
              className="text-xs text-light-400 hover:text-white"
            >
              {showPasteInput ? "Hide Paste Box" : "Paste Text Instead"}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading}
            className="border-light-800 bg-dark-300 text-light-100 hover:bg-dark-300/80"
          >
            {isUploading ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Upload className="size-4 text-primary-200" aria-hidden="true" />
            )}
            {isUploading
              ? "Extracting Resume..."
              : "Upload PDF or DOCX (Max 2 MB)"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setShowPasteInput((prev) => !prev)}
            className="text-light-400 hover:text-white"
          >
            {showPasteInput ? "Hide Paste Box" : "Or paste resume text"}
          </Button>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        aria-label="Upload resume PDF or DOCX"
        accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        onChange={handleFileSelected}
        className="hidden"
      />

      {showPasteInput && (
        <div className="space-y-2 pt-2 border-t border-light-800/70">
          <Label
            htmlFor="resume-paste-input"
            className="text-xs text-light-100"
          >
            Paste Resume Text (up to 6,000 characters)
          </Label>
          <textarea
            id="resume-paste-input"
            rows={5}
            value={pastedText}
            onChange={(e) => setPastedText(e.target.value)}
            placeholder="Paste your resume summary, experience, and projects here..."
            className="w-full rounded-lg border border-light-800 bg-dark-300 px-3 py-2 text-sm text-white placeholder:text-light-400 focus:border-primary-200"
          />
          <div className="flex items-center justify-between">
            <span className="text-xs text-light-400">
              {pastedText.length.toLocaleString()} / 6,000 chars
            </span>
            <Button
              type="button"
              size="sm"
              className="btn-primary"
              onClick={handlePasteSubmit}
              disabled={isUploading}
            >
              {isUploading ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                "Save Resume Text"
              )}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
