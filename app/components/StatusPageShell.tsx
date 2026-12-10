import React, { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BRAND } from "@/constants/brand";

export interface StatusAction {
  label: string;
  href?: string;
  onClick?: () => void;
  disabled?: boolean;
  loading?: boolean;
}

interface StatusPageShellProps {
  icon: ReactNode;
  badge?: string;
  title: string;
  description: string;
  primaryAction?: StatusAction;
  secondaryAction?: StatusAction;
  referenceCode?: string;
  showBrand?: boolean;
  compact?: boolean;
  children?: ReactNode;
}

function renderAction(action: StatusAction, variant: "primary" | "secondary") {
  const className =
    variant === "primary"
      ? "btn-primary w-full sm:w-fit sm:min-w-[164px]"
      : "btn-secondary w-full sm:w-fit sm:min-w-[164px] border border-light-800";

  if (action.href) {
    return (
      <Button asChild className={className}>
        <Link href={action.href}>{action.label}</Link>
      </Button>
    );
  }

  return (
    <Button
      type="button"
      onClick={action.onClick}
      disabled={action.disabled || action.loading}
      className={className}
    >
      {action.loading ? (
        <span className="inline-flex items-center gap-2">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          {action.label}
        </span>
      ) : (
        action.label
      )}
    </Button>
  );
}

export function StatusPageShell({
  icon,
  badge,
  title,
  description,
  primaryAction,
  secondaryAction,
  referenceCode,
  showBrand = true,
  compact = false,
  children,
}: StatusPageShellProps) {
  return (
    <section
      aria-label={title}
      className={`flex items-center justify-center w-full px-4 py-6 sm:px-6 ${
        compact ? "min-h-[60vh]" : "min-h-dvh"
      }`}
    >
      <div className="card-border w-full max-w-[540px]">
        <div className="card flex flex-col items-center text-center gap-5 p-6 sm:p-10">
          {showBrand && (
            <Link
              href="/"
              className="flex items-center gap-2 text-primary-100 hover:opacity-90 transition-opacity"
            >
              <Image
                src="/logo.svg"
                alt=""
                width={32}
                height={32}
                aria-hidden="true"
              />
              <span className="text-lg font-semibold">{BRAND.name}</span>
            </Link>
          )}

          <div
            className="flex items-center justify-center size-16 rounded-2xl border border-primary-200/25 bg-primary-200/10 text-primary-200"
            aria-hidden="true"
          >
            {icon}
          </div>

          {badge && (
            <span className="inline-flex items-center rounded-full border border-primary-200/30 bg-primary-200/10 px-3 py-1 text-xs font-medium tracking-wide text-primary-100">
              {badge}
            </span>
          )}

          <div className="space-y-2.5 max-w-md">
            <h1 className="text-2xl sm:text-3xl font-semibold text-white">
              {title}
            </h1>
            <p className="text-sm sm:text-base text-light-400 leading-relaxed">
              {description}
            </p>
          </div>

          {children}

          {(primaryAction || secondaryAction) && (
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 w-full pt-2">
              {primaryAction && renderAction(primaryAction, "primary")}
              {secondaryAction && renderAction(secondaryAction, "secondary")}
            </div>
          )}

          {referenceCode && (
            <p className="text-xs text-light-600 pt-2">
              Reference: <span className="font-mono">{referenceCode}</span>
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

export default StatusPageShell;
