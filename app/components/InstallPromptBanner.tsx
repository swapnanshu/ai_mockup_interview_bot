"use client";

import React, { useLayoutEffect, useRef, useState } from "react";
import Image from "next/image";
import { Download, Share, X } from "lucide-react";

import { BRAND } from "@/constants/brand";
import { usePwa } from "@/app/components/PwaProvider";
import { cn } from "@/lib/utils";

const CARD_PADDING_PX = 16;

interface Metrics {
  cardWidth: number;
  cardHeight: number;
  buttonWidth: number;
  buttonHeight: number;
}

export function InstallPromptBanner() {
  const {
    installUiMode,
    isInstallable,
    isIosGuideAvailable,
    promptInstall,
    dismissBanner,
  } = usePwa();

  const [installing, setInstalling] = useState(false);
  const [metrics, setMetrics] = useState<Metrics | null>(null);

  const cardRef = useRef<HTMLDivElement | null>(null);
  const installButtonRef = useRef<HTMLButtonElement | null>(null);

  const isVisible = installUiMode !== "hidden";
  const isExpanded = installUiMode === "expanded";
  const isIosOnly = !isInstallable && isIosGuideAvailable;

  useLayoutEffect(() => {
    if (!isVisible) return;

    const measure = () => {
      const cardEl = cardRef.current;
      const btnEl = installButtonRef.current;
      if (!cardEl || !btnEl) return;

      const cardRect = cardEl.getBoundingClientRect();
      const btnRect = btnEl.getBoundingClientRect();

      const next: Metrics = {
        cardWidth: Math.round(cardRect.width),
        cardHeight: Math.round(cardRect.height),
        buttonWidth: Math.round(btnRect.width),
        buttonHeight: Math.round(btnRect.height),
      };

      if (next.cardWidth > 0 && next.buttonWidth > 0) {
        setMetrics((prev) =>
          prev &&
          prev.cardWidth === next.cardWidth &&
          prev.cardHeight === next.cardHeight &&
          prev.buttonWidth === next.buttonWidth &&
          prev.buttonHeight === next.buttonHeight
            ? prev
            : next
        );
      }
    };

    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [isVisible, isIosOnly, installing]);

  if (!isVisible) {
    return null;
  }

  async function handlePrimaryAction() {
    if (installing) return;
    setInstalling(true);
    try {
      await promptInstall();
    } finally {
      setInstalling(false);
    }
  }

  const topInset = metrics
    ? Math.max(0, metrics.cardHeight - CARD_PADDING_PX - metrics.buttonHeight)
    : 96;
  const leftInset = metrics
    ? Math.max(0, metrics.cardWidth - CARD_PADDING_PX - metrics.buttonWidth)
    : 220;
  const buttonRadius = metrics ? Math.ceil(metrics.buttonHeight / 2) : 18;

  const clipPathValue = isExpanded
    ? "inset(0px 0px 0px 0px round 16px)"
    : `inset(${topInset}px ${CARD_PADDING_PX}px ${CARD_PADDING_PX}px ${leftInset}px round ${buttonRadius}px)`;

  return (
    <aside
      role="region"
      aria-label="Install application"
      data-testid="pwa-install-banner"
      data-mode={installUiMode}
      className="fixed right-2 bottom-[max(0.5rem,env(safe-area-inset-bottom))] sm:right-3 sm:bottom-3 z-50 no-print pointer-events-none animate-fadeIn"
    >
      <div
        ref={cardRef}
        className="relative w-[min(calc(100vw-1rem),360px)]"
      >
        {/* GPU-composited card shell: clips smoothly from all sides directly onto the stationary button */}
        <div
          aria-hidden={!isExpanded}
          style={{
            clipPath: clipPathValue,
            transitionProperty: "clip-path, opacity",
            transitionDuration: isExpanded ? "420ms, 200ms" : "460ms, 180ms",
            transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1), ease-out",
            transitionDelay: isExpanded ? "0ms, 0ms" : "0ms, 280ms",
          }}
          className={cn(
            "rounded-2xl border border-primary-200/25 bg-[#10131E]/95 p-4 backdrop-blur-xl shadow-[0_20px_50px_rgba(0,0,0,0.65)] will-change-[clip-path,opacity] motion-reduce:transition-none",
            isExpanded
              ? "opacity-100 pointer-events-auto"
              : "opacity-0 pointer-events-none"
          )}
        >
          {/* Card chrome dissolves cleanly before the clip edge reaches the text */}
          <div
            className={cn(
              "transition-opacity duration-150 ease-out motion-reduce:transition-none",
              isExpanded ? "opacity-100 delay-75" : "opacity-0"
            )}
          >
            <button
              type="button"
              onClick={dismissBanner}
              tabIndex={isExpanded ? 0 : -1}
              aria-label="Dismiss install notification"
              className="absolute top-3 right-3 inline-flex size-7 items-center justify-center rounded-lg text-light-400 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
            >
              <X className="size-4" aria-hidden="true" />
            </button>

            <div className="flex items-start gap-3.5 pr-6">
              <div className="relative size-11 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-[#08090D] shadow-md">
                <Image
                  src="/icons/icon-192x192.png"
                  alt=""
                  width={44}
                  height={44}
                  aria-hidden="true"
                  className="size-full object-cover"
                />
              </div>

              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-sm font-semibold text-white leading-snug">
                  Install {BRAND.name}
                </p>
                <p className="text-xs text-light-400 leading-relaxed">
                  Launch faster in its own app window with instant offline support.
                </p>
              </div>
            </div>

            <div className="mt-3.5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={dismissBanner}
                tabIndex={isExpanded ? 0 : -1}
                className="rounded-full px-3 py-1.5 text-xs font-medium text-light-400 hover:bg-white/5 hover:text-light-100 transition-colors cursor-pointer"
              >
                Not now
              </button>

              {/* Exact spacer reserving space for the stationary Install App button */}
              <div
                aria-hidden="true"
                style={{
                  width: `${metrics?.buttonWidth ?? 122}px`,
                  height: `${metrics?.buttonHeight ?? 36}px`,
                }}
                className="shrink-0"
              />
            </div>
          </div>
        </div>

        {/* Stationary Install App button — never moves a single pixel during morph */}
        <button
          ref={installButtonRef}
          type="button"
          onClick={handlePrimaryAction}
          disabled={installing}
          data-testid="pwa-install-pill"
          className="absolute bottom-4 right-4 z-10 pointer-events-auto inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-emerald-400 px-4 text-xs font-bold text-[#04140D] shadow-[0_8px_24px_rgba(16,185,129,0.28)] hover:bg-emerald-300 disabled:opacity-60 whitespace-nowrap transition-colors cursor-pointer"
        >
          {isIosOnly ? (
            <Share className="size-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <Download className="size-3.5 shrink-0" aria-hidden="true" />
          )}
          <span>
            {installing
              ? "Opening..."
              : isIosOnly
                ? "How to Install"
                : "Install App"}
          </span>
        </button>
      </div>
    </aside>
  );
}
