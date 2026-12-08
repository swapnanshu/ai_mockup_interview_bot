import type {
  DurationPreset,
  InterviewType,
  SeniorityLevel,
  TrackId,
} from "@/lib/schemas/interview";

export interface DurationBudget {
  id: DurationPreset;
  label: string;
  description: string;
  targetDurationSec: number;
  softWrapUpSec: number;
  hardCutoffSec: number;
  minModules: number;
  maxModules: number;
}

export const DURATION_PRESETS: Record<DurationPreset, DurationBudget> = {
  quick_drill: {
    id: "quick_drill",
    label: "Quick Drill",
    description: "~8 min • 2–3 competency modules",
    targetDurationSec: 8 * 60,
    softWrapUpSec: 7 * 60,
    hardCutoffSec: 9 * 60 + 30,
    minModules: 2,
    maxModules: 3,
  },
  full_mock: {
    id: "full_mock",
    label: "Full Mock",
    description: "~15 min • 4–5 competency modules",
    targetDurationSec: 15 * 60,
    softWrapUpSec: 13 * 60 + 30,
    hardCutoffSec: 16 * 60 + 30,
    minModules: 4,
    maxModules: 5,
  },
};

export interface TrackLevelConfig {
  level: SeniorityLevel;
  label: string;
  defaultSkills: string[];
  focusAreas: string[];
}

export interface CuratedTrackCatalogEntry {
  id: TrackId;
  label: string;
  roleTitle: string;
  description: string;
  defaultInterviewType: InterviewType;
  levels: Record<SeniorityLevel, TrackLevelConfig>;
}

export const CURATED_TRACKS_CATALOG: Record<TrackId, CuratedTrackCatalogEntry> = {
  frontend: {
    id: "frontend",
    label: "Frontend",
    roleTitle: "Frontend Engineer",
    description:
      "UI architecture, state management, browser performance, and accessibility.",
    defaultInterviewType: "technical",
    levels: {
      entry: {
        level: "entry",
        label: "Entry (0–2 yrs)",
        defaultSkills: ["React", "TypeScript", "HTML/CSS", "JavaScript"],
        focusAreas: [
          "Component lifecycle and hooks",
          "DOM events and async fetching",
          "Semantic HTML and basic accessibility",
        ],
      },
      mid: {
        level: "mid",
        label: "Mid (2–5 yrs)",
        defaultSkills: ["React", "TypeScript", "Next.js", "CSS", "Testing"],
        focusAreas: [
          "State architecture and data synchronization",
          "Core Web Vitals and rendering optimization",
          "Error boundaries, caching, and testing strategy",
        ],
      },
      senior: {
        level: "senior",
        label: "Senior (5+ yrs)",
        defaultSkills: [
          "React",
          "TypeScript",
          "Next.js",
          "Web Performance",
          "Design Systems",
        ],
        focusAreas: [
          "Large-scale frontend architecture and micro-frontends",
          "Browser internals, bundle splitting, and latency budgets",
          "Cross-team design systems and technical trade-offs",
        ],
      },
    },
  },
  backend: {
    id: "backend",
    label: "Backend",
    roleTitle: "Backend Engineer",
    description:
      "APIs, databases, concurrency, caching, reliability, and security.",
    defaultInterviewType: "technical",
    levels: {
      entry: {
        level: "entry",
        label: "Entry (0–2 yrs)",
        defaultSkills: ["Node.js", "REST APIs", "PostgreSQL", "Git"],
        focusAreas: [
          "RESTful endpoint design and validation",
          "Relational schemas, joins, and basic indexing",
          "Auth fundamentals and error handling",
        ],
      },
      mid: {
        level: "mid",
        label: "Mid (2–5 yrs)",
        defaultSkills: ["Node.js", "PostgreSQL", "Redis", "REST APIs", "Docker"],
        focusAreas: [
          "Query optimization, transactions, and isolation levels",
          "Caching strategies and cache invalidation",
          "Idempotency, rate limiting, and observability",
        ],
      },
      senior: {
        level: "senior",
        label: "Senior (5+ yrs)",
        defaultSkills: [
          "Distributed Systems",
          "PostgreSQL",
          "Redis",
          "Kafka",
          "Kubernetes",
        ],
        focusAreas: [
          "High-throughput service design and backpressure",
          "Data consistency, sharding, and failure recovery",
          "SLOs, incident mitigation, and architectural trade-offs",
        ],
      },
    },
  },
  fullstack: {
    id: "fullstack",
    label: "Full-Stack",
    roleTitle: "Full-Stack Engineer",
    description:
      "End-to-end product delivery across frontend, APIs, data modeling, and deployment.",
    defaultInterviewType: "mixed",
    levels: {
      entry: {
        level: "entry",
        label: "Entry (0–2 yrs)",
        defaultSkills: ["TypeScript", "React", "Node.js", "SQL"],
        focusAreas: [
          "End-to-end CRUD feature implementation",
          "Client-server contracts and form validation",
          "Basic debugging across stack layers",
        ],
      },
      mid: {
        level: "mid",
        label: "Mid (2–5 yrs)",
        defaultSkills: ["TypeScript", "Next.js", "React", "Node.js", "PostgreSQL"],
        focusAreas: [
          "SSR/CSR boundaries and API latency",
          "Auth, session security, and schema migrations",
          "Pragmatic product scoping and ownership",
        ],
      },
      senior: {
        level: "senior",
        label: "Senior (5+ yrs)",
        defaultSkills: [
          "TypeScript",
          "Next.js",
          "Node.js",
          "PostgreSQL",
          "Cloud Architecture",
        ],
        focusAreas: [
          "End-to-end system boundaries and data flows",
          "Zero-downtime migrations and observability",
          "Technical leadership and cross-functional trade-offs",
        ],
      },
    },
  },
  system_design: {
    id: "system_design",
    label: "System Design",
    roleTitle: "Software Engineer (System Design)",
    description:
      "Scalable distributed systems, data partitioning, bottlenecks, and trade-offs.",
    defaultInterviewType: "technical",
    levels: {
      entry: {
        level: "entry",
        label: "Entry (0–2 yrs)",
        defaultSkills: ["HTTP", "Databases", "Caching", "Load Balancing"],
        focusAreas: [
          "Core client-server architecture and scaling basics",
          "SQL vs NoSQL trade-offs",
          "Basic caching and bottleneck identification",
        ],
      },
      mid: {
        level: "mid",
        label: "Mid (2–5 yrs)",
        defaultSkills: [
          "Distributed Systems",
          "Caching",
          "Queues",
          "Databases",
          "CDN",
        ],
        focusAreas: [
          "Capacity estimation and API/data modeling",
          "Async queues, fan-out, and read/write scaling",
          "Fault tolerance and single-point-of-failure removal",
        ],
      },
      senior: {
        level: "senior",
        label: "Senior (5+ yrs)",
        defaultSkills: [
          "Distributed Systems",
          "Sharding",
          "Consensus",
          "Event Streaming",
          "Multi-Region",
        ],
        focusAreas: [
          "Multi-region replication, CAP/PACELC trade-offs",
          "Partitioning keys, hot-spot mitigation, and consistency",
          "Cost, operability, and graceful degradation under load",
        ],
      },
    },
  },
  behavioral: {
    id: "behavioral",
    label: "Behavioral",
    roleTitle: "Software Engineer (Behavioral)",
    description:
      "STAR storytelling, ownership, conflict resolution, and cross-team leadership.",
    defaultInterviewType: "behavioral",
    levels: {
      entry: {
        level: "entry",
        label: "Entry (0–2 yrs)",
        defaultSkills: ["Collaboration", "Learning Agility", "Ownership"],
        focusAreas: [
          "Receiving feedback and debugging unfamiliar code",
          "Team communication and asking for help effectively",
          "Delivering scoped tasks reliably",
        ],
      },
      mid: {
        level: "mid",
        label: "Mid (2–5 yrs)",
        defaultSkills: ["Ownership", "Collaboration", "Execution", "Mentoring"],
        focusAreas: [
          "End-to-end project ownership and handling ambiguity",
          "Resolving technical disagreements constructively",
          "Learning from production mistakes or missed deadlines",
        ],
      },
      senior: {
        level: "senior",
        label: "Senior (5+ yrs)",
        defaultSkills: [
          "Leadership",
          "Ownership",
          "Cross-Team Alignment",
          "Mentorship",
        ],
        focusAreas: [
          "Influencing without authority and driving alignment",
          "Navigating high-stakes trade-offs and incident leadership",
          "Raising engineering bar and mentoring peers",
        ],
      },
    },
  },
};

export const CURATED_TRACK_LIST: CuratedTrackCatalogEntry[] = Object.values(
  CURATED_TRACKS_CATALOG
);
