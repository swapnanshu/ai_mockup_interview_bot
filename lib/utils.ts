import { interviewCovers } from "@/constants";
import {
  resolveTechIcon,
  resolveTechIcons,
  type ResolvedTechIcon,
} from "@/lib/icons/techRegistry";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export { resolveTechIcon, resolveTechIcons, type ResolvedTechIcon };

/**
 * @deprecated Use synchronous `resolveTechIcons()` directly.
 * Retained as a zero-network compatibility shim.
 */
export const getTechLogos = async (techArray: string[]) => {
  return resolveTechIcons(techArray).map((item) => ({
    tech: item.tech,
    url: item.url ?? "/tech.svg",
  }));
};

/**
 * @deprecated Random company covers are no longer used; use `InterviewBadge`.
 */
export const getRandomInterviewCover = () => {
  const randomIndex = Math.floor(Math.random() * interviewCovers.length);
  return `/covers${interviewCovers[randomIndex]}`;
};
