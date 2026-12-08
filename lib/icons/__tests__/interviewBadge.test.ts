import { describe, expect, it } from "vitest";
import { resolveInterviewBadge } from "@/lib/icons/interviewBadge";
import {
  resolveTechIcon,
  resolveTechIcons,
} from "@/lib/icons/techRegistry";

describe("resolveInterviewBadge", () => {
  it("resolves all 5 curated tracks to dedicated Lucide icons deterministically", () => {
    expect(
      resolveInterviewBadge({ setupMode: "curated", trackId: "frontend" })
    ).toMatchObject({ iconType: "lucide", slugOrIconName: "Code2" });

    expect(
      resolveInterviewBadge({ setupMode: "curated", trackId: "backend" })
    ).toMatchObject({ iconType: "lucide", slugOrIconName: "Server" });

    expect(
      resolveInterviewBadge({ setupMode: "curated", trackId: "fullstack" })
    ).toMatchObject({ iconType: "lucide", slugOrIconName: "Layers" });

    expect(
      resolveInterviewBadge({ setupMode: "curated", trackId: "system_design" })
    ).toMatchObject({ iconType: "lucide", slugOrIconName: "Network" });

    expect(
      resolveInterviewBadge({ setupMode: "curated", trackId: "behavioral" })
    ).toMatchObject({ iconType: "lucide", slugOrIconName: "MessageSquare" });
  });

  it("uses the first recognized Devicon technology in tailored mode", () => {
    const badge = resolveInterviewBadge({
      setupMode: "tailored",
      role: "Senior Backend Engineer",
      techstack: ["Distributed Systems", "Python", "PostgreSQL"],
    });

    expect(badge.iconType).toBe("devicon");
    expect(badge.slugOrIconName).toBe("python");
    expect(badge.url).toContain("python/python-original.svg");
  });

  it("falls back to role keyword inference when techstack has no Devicon matches", () => {
    expect(
      resolveInterviewBadge({
        setupMode: "tailored",
        role: "Site Reliability & Cloud Engineer",
        techstack: ["Observability"],
      })
    ).toMatchObject({ iconType: "lucide", slugOrIconName: "Cloud" });

    expect(
      resolveInterviewBadge({
        setupMode: "tailored",
        role: "Machine Learning Scientist",
        techstack: ["ProprietaryML"],
      })
    ).toMatchObject({ iconType: "lucide", slugOrIconName: "Cpu" });

    expect(
      resolveInterviewBadge({
        setupMode: "tailored",
        role: "iOS Mobile Engineer",
        techstack: [],
      })
    ).toMatchObject({ iconType: "lucide", slugOrIconName: "Smartphone" });

    expect(
      resolveInterviewBadge({
        setupMode: "tailored",
        role: "Engineering Manager",
        techstack: [],
      })
    ).toMatchObject({ iconType: "lucide", slugOrIconName: "MessageSquare" });

    expect(
      resolveInterviewBadge({
        setupMode: "tailored",
        role: "Operations Generalist",
        techstack: [],
      })
    ).toMatchObject({ iconType: "lucide", slugOrIconName: "Briefcase" });
  });
});

describe("resolveTechIcon & resolveTechIcons", () => {
  it("resolves expanded engineering technologies synchronously", () => {
    for (const [input, expectedSlug] of [
      ["Python", "python"],
      ["Go", "go"],
      ["Rust", "rust"],
      ["C++", "cplusplus"],
      ["Kafka", "apachekafka"],
      ["Terraform", "terraform"],
      ["Kubernetes", "kubernetes"],
      ["AWS", "amazonwebservices"],
      ["FastAPI", "fastapi"],
      ["Playwright", "playwright"],
    ] as const) {
      const resolved = resolveTechIcon(input);
      expect(resolved.kind).toBe("devicon");
      expect(resolved.slug).toBe(expectedSlug);
      expect(resolved.url).toMatch(/^https:\/\/cdn\.jsdelivr\.net\/gh\/devicons\/devicon/);
    }
  });

  it("maps conceptual non-logo skills to clean local Lucide icons", () => {
    for (const [skill, expectedIcon] of [
      ["Distributed Systems", "Network"],
      ["REST APIs", "Webhook"],
      ["Caching", "Zap"],
      ["Leadership", "Users"],
      ["System Design", "Network"],
      ["Security", "Lock"],
    ] as const) {
      const resolved = resolveTechIcon(skill);
      expect(resolved.kind).toBe("lucide");
      expect(resolved.lucideIcon).toBe(expectedIcon);
      expect(resolved.url).toBeUndefined();
    }
  });

  it("returns local /tech.svg fallback for unrecognized tech names", () => {
    const resolved = resolveTechIcon("InternalAcmeTool9000");
    expect(resolved.kind).toBe("fallback");
    expect(resolved.url).toBe("/tech.svg");
  });

  it("filters empty entries in resolveTechIcons", () => {
    const list = resolveTechIcons(["React", "   ", "PostgreSQL"]);
    expect(list).toHaveLength(2);
    expect(list[0].slug).toBe("react");
    expect(list[1].slug).toBe("postgresql");
  });
});
