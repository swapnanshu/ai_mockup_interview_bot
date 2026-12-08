import { resolveTechIcon } from "@/lib/icons/techRegistry";

export type BadgeLucideIconName =
  | "Code2"
  | "Server"
  | "Layers"
  | "Network"
  | "MessageSquare"
  | "Cloud"
  | "Cpu"
  | "Smartphone"
  | "Briefcase";

export interface InterviewBadgeInput {
  setupMode?: string;
  trackId?: string;
  role?: string;
  techstack?: string[];
  interviewType?: string;
}

export interface InterviewBadgeDescriptor {
  iconType: "devicon" | "lucide";
  slugOrIconName: string;
  url?: string;
  label: string;
  accentClass: string;
}

const CURATED_TRACK_BADGES: Record<string, InterviewBadgeDescriptor> = {
  frontend: {
    iconType: "lucide",
    slugOrIconName: "Code2",
    label: "Frontend Engineering",
    accentClass: "border-sky-400/30 bg-sky-500/15 text-sky-300",
  },
  backend: {
    iconType: "lucide",
    slugOrIconName: "Server",
    label: "Backend Engineering",
    accentClass: "border-emerald-400/30 bg-emerald-500/15 text-emerald-300",
  },
  fullstack: {
    iconType: "lucide",
    slugOrIconName: "Layers",
    label: "Full-Stack Engineering",
    accentClass: "border-violet-400/30 bg-violet-500/15 text-violet-300",
  },
  system_design: {
    iconType: "lucide",
    slugOrIconName: "Network",
    label: "System Design",
    accentClass: "border-cyan-400/30 bg-cyan-500/15 text-cyan-300",
  },
  behavioral: {
    iconType: "lucide",
    slugOrIconName: "MessageSquare",
    label: "Behavioral & Leadership",
    accentClass: "border-amber-400/30 bg-amber-500/15 text-amber-300",
  },
};

function inferRoleBadge(
  role = "",
  interviewType = ""
): InterviewBadgeDescriptor {
  const lowerRole = role.toLowerCase();
  const lowerType = interviewType.toLowerCase();

  if (/\b(frontend|front-end|ui|ux|react|angular|vue|web)\b/.test(lowerRole)) {
    return {
      iconType: "lucide",
      slugOrIconName: "Code2",
      label: role || "Frontend",
      accentClass: "border-sky-400/30 bg-sky-500/15 text-sky-300",
    };
  }

  if (/\b(full-?stack|full stack)\b/.test(lowerRole)) {
    return {
      iconType: "lucide",
      slugOrIconName: "Layers",
      label: role || "Full-Stack",
      accentClass: "border-violet-400/30 bg-violet-500/15 text-violet-300",
    };
  }

  if (/\b(system design|architect|distributed)\b/.test(lowerRole)) {
    return {
      iconType: "lucide",
      slugOrIconName: "Network",
      label: role || "System Design",
      accentClass: "border-cyan-400/30 bg-cyan-500/15 text-cyan-300",
    };
  }

  if (/\b(devops|cloud|sre|infra|infrastructure|platform)\b/.test(lowerRole)) {
    return {
      iconType: "lucide",
      slugOrIconName: "Cloud",
      label: role || "Cloud & DevOps",
      accentClass: "border-indigo-400/30 bg-indigo-500/15 text-indigo-300",
    };
  }

  if (
    /\b(data|ml|ai|machine learning|analytics|scientist)\b/.test(lowerRole)
  ) {
    return {
      iconType: "lucide",
      slugOrIconName: "Cpu",
      label: role || "Data & AI",
      accentClass: "border-fuchsia-400/30 bg-fuchsia-500/15 text-fuchsia-300",
    };
  }

  if (/\b(mobile|ios|android|flutter|swift|kotlin)\b/.test(lowerRole)) {
    return {
      iconType: "lucide",
      slugOrIconName: "Smartphone",
      label: role || "Mobile",
      accentClass: "border-teal-400/30 bg-teal-500/15 text-teal-300",
    };
  }

  if (/\b(backend|back-end|api|server|database|db)\b/.test(lowerRole)) {
    return {
      iconType: "lucide",
      slugOrIconName: "Server",
      label: role || "Backend",
      accentClass: "border-emerald-400/30 bg-emerald-500/15 text-emerald-300",
    };
  }

  if (
    /\b(behavioral|manager|leadership|director|product)\b/.test(lowerRole) ||
    lowerType === "behavioral"
  ) {
    return {
      iconType: "lucide",
      slugOrIconName: "MessageSquare",
      label: role || "Behavioral",
      accentClass: "border-amber-400/30 bg-amber-500/15 text-amber-300",
    };
  }

  return {
    iconType: "lucide",
    slugOrIconName: "Briefcase",
    label: role || "Mock Interview",
    accentClass: "border-primary-200/30 bg-primary-200/10 text-primary-200",
  };
}

/**
 * Deterministically resolves an apt icon medallion for an interview card or header.
 * Never uses random company logos.
 */
export function resolveInterviewBadge(
  input: InterviewBadgeInput
): InterviewBadgeDescriptor {
  const { setupMode, trackId, role, techstack = [], interviewType } = input;

  // 1. Curated track takes priority when present
  if (trackId && CURATED_TRACK_BADGES[trackId]) {
    return CURATED_TRACK_BADGES[trackId];
  }

  // 2. Tailored mode (or general): use first recognized Devicon technology
  if (setupMode !== "curated" && techstack.length > 0) {
    for (const tech of techstack) {
      const resolved = resolveTechIcon(tech);
      if (resolved.kind === "devicon" && resolved.slug && resolved.url) {
        return {
          iconType: "devicon",
          slugOrIconName: resolved.slug,
          url: resolved.url,
          label: resolved.tech,
          accentClass: "border-primary-200/30 bg-primary-200/10 text-primary-100",
        };
      }
    }
  }

  // 3. Fallback to deterministic role/type category icon
  return inferRoleBadge(role, interviewType);
}
