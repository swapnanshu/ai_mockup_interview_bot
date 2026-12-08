import React from "react";
import {
  Accessibility,
  Binary,
  Boxes,
  Briefcase,
  Cloud,
  Cpu,
  Database,
  FlaskConical,
  Gauge,
  Handshake,
  Layers,
  Lock,
  Network,
  Palette,
  Radio,
  Scale,
  ShieldCheck,
  Users,
  Webhook,
  Zap,
} from "lucide-react";

import { cn, resolveTechIcons } from "@/lib/utils";
import { type ConceptualIconName } from "@/lib/icons/techRegistry";
import { TechIconImage } from "@/app/components/TechIconImage";

const CONCEPTUAL_LUCIDE_MAP: Record<
  ConceptualIconName,
  React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>
> = {
  Network,
  Webhook,
  Zap,
  Layers,
  Scale,
  Database,
  Users,
  ShieldCheck,
  Handshake,
  Palette,
  FlaskConical,
  Lock,
  Cloud,
  Cpu,
  Accessibility,
  Gauge,
  Boxes,
  Binary,
  Radio,
  Briefcase,
};

export const TechStackIcons = ({ techStack }: TechIconProps) => {
  const resolved = resolveTechIcons(techStack || []);
  const visible = resolved.slice(0, 3);
  const overflowCount = Math.max(0, resolved.length - 3);
  const overflowNames = resolved
    .slice(3)
    .map((item) => item.tech)
    .join(", ");

  if (visible.length === 0) {
    return null;
  }

  return (
    <div
      className="flex flex-row items-center"
      aria-label={`Technologies: ${resolved.map((r) => r.tech).join(", ")}`}
    >
      {visible.map((item, index) => {
        const LucideIcon =
          item.kind === "lucide" && item.lucideIcon
            ? CONCEPTUAL_LUCIDE_MAP[item.lucideIcon]
            : null;

        return (
          <div
            key={`${item.tech}-${index}`}
            tabIndex={0}
            aria-label={item.tech}
            className={cn(
              "relative group bg-dark-300 border border-light-800 rounded-full p-2 flex-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-200",
              index >= 1 && "-ml-2.5"
            )}
          >
            <span
              role="tooltip"
              className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 hidden group-hover:flex group-focus-within:flex whitespace-nowrap px-2 py-1 text-xs text-white bg-dark-200 border border-light-800 rounded-md shadow-md z-20"
            >
              {item.tech}
            </span>

            {LucideIcon ? (
              <LucideIcon
                className="size-4 text-primary-200"
                aria-hidden={true}
              />
            ) : (
              <TechIconImage
                src={item.url || "/tech.svg"}
                alt={item.tech}
                className="size-4 object-contain"
              />
            )}
          </div>
        );
      })}

      {overflowCount > 0 && (
        <div
          tabIndex={0}
          aria-label={`${overflowCount} more: ${overflowNames}`}
          className="relative group -ml-2 bg-dark-200 border border-light-800 rounded-full px-2 py-1 text-[11px] font-semibold text-light-100 flex-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-200"
        >
          <span
            role="tooltip"
            className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 hidden group-hover:flex group-focus-within:flex whitespace-nowrap px-2 py-1 text-xs text-white bg-dark-200 border border-light-800 rounded-md shadow-md z-20"
          >
            {overflowNames}
          </span>
          +{overflowCount}
        </div>
      )}
    </div>
  );
};
