import React from "react";
import {
  Briefcase,
  Cloud,
  Code2,
  Cpu,
  Layers,
  MessageSquare,
  Network,
  Server,
  Smartphone,
} from "lucide-react";

import {
  type InterviewBadgeInput,
  resolveInterviewBadge,
} from "@/lib/icons/interviewBadge";
import { TechIconImage } from "@/app/components/TechIconImage";
import { cn } from "@/lib/utils";

interface InterviewBadgeProps extends InterviewBadgeInput {
  size?: "sm" | "md";
  className?: string;
}

const LUCIDE_ICON_MAP = {
  Code2,
  Server,
  Layers,
  Network,
  MessageSquare,
  Cloud,
  Cpu,
  Smartphone,
  Briefcase,
} as const;

export function InterviewBadge({
  setupMode,
  trackId,
  role,
  techstack,
  interviewType,
  size = "md",
  className,
}: InterviewBadgeProps) {
  const badge = resolveInterviewBadge({
    setupMode,
    trackId,
    role,
    techstack,
    interviewType,
  });

  const containerSize = size === "sm" ? "size-10 rounded-xl" : "size-12 rounded-2xl";
  const iconSize = size === "sm" ? "size-5" : "size-6";

  const LucideIcon =
    badge.iconType === "lucide"
      ? LUCIDE_ICON_MAP[badge.slugOrIconName as keyof typeof LUCIDE_ICON_MAP] ??
        Briefcase
      : null;

  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center border",
        containerSize,
        badge.accentClass,
        className
      )}
      aria-label={badge.label}
      title={badge.label}
    >
      {badge.iconType === "devicon" && badge.url ? (
        <TechIconImage
          src={badge.url}
          alt={badge.label}
          className={cn(iconSize, "object-contain")}
        />
      ) : (
        LucideIcon && <LucideIcon className={iconSize} aria-hidden="true" />
      )}
    </div>
  );
}

export default InterviewBadge;
