"use client";

import React, { useState } from "react";
import Image from "next/image";
import { Download, Share, X } from "lucide-react";

import { BRAND } from "@/constants/brand";
import { usePwa } from "@/app/components/PwaProvider";

export function InstallPromptBanner() {
  const {
    bannerVisible,
    isInstallable,
    isIosGuideAvailable,
    promptInstall,
    dismissBanner,
  } = usePwa();

  const [installing, setInstalling] = useState(false);

  if (!bannerVisible) {
    return null;
  }

  const isIosOnly = !isInstallable && isIosGuideAvailable;

  async function handlePrimaryAction() {
    if (installing) return;
    setInstalling(true);
    try {
      await promptInstall();
    } finally {
      setInstalling(false);
    }
  }

  return (
    <aside
      role="region"
      aria-label="Install application"
      data-testid="pwa-install-banner"
      className="fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-full sm:max-w-sm z-50 no-print animate-fadeIn"
    >
      <div className="relative rounded-2xl border border-primary-200/25 bg-[#10131E]/95 p-4 shadow-[0_20px_50px_rgba(0,0,0,0.65)] backdrop-blur-xl">
        <button
          type="button"
          onClick={dismissBanner}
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
            className="rounded-full px-3 py-1.5 text-xs font-medium text-light-400 hover:bg-white/5 hover:text-light-100 transition-colors cursor-pointer"
          >
            Not now
          </button>

          <button
            type="button"
            onClick={handlePrimaryAction}
            disabled={installing}
            className="inline-flex items-center gap-1.5 rounded-full bg-primary-200 px-3.5 py-1.5 text-xs font-bold text-dark-100 hover:bg-primary-200/90 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {isIosOnly ? (
              <Share className="size-3.5" aria-hidden="true" />
            ) : (
              <Download className="size-3.5" aria-hidden="true" />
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
      </div>
    </aside>
  );
}
