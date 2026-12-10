export type LogoVariant = "breakthrough" | "carved-gem";

export const BRAND = {
  name: "AI Interview Prep",
  shortName: "Interview Prep",
  tagline: "Practice real-time voice interviews with AI",
  description:
    "AI-powered voice mock interview coach with role-tailored plans and evidence-backed 6-zone feedback.",
  supportNote: "Need help? Try refreshing the page or signing in again.",
  activeLogoVariant: "breakthrough" as LogoVariant,
} as const;
