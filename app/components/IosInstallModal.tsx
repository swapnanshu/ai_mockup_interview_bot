"use client";

import React, { useEffect, useRef } from "react";
import Image from "next/image";
import { PlusSquare, Share, X } from "lucide-react";

import { BRAND } from "@/constants/brand";
import { usePwa } from "@/app/components/PwaProvider";

export function IosInstallModal() {
  const { iosModalOpen, setIosModalOpen } = usePwa();
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!iosModalOpen) return;

    closeBtnRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setIosModalOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [iosModalOpen, setIosModalOpen]);

  if (!iosModalOpen) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black/70 backdrop-blur-sm no-print animate-fadeIn"
      onClick={() => setIosModalOpen(false)}
      data-testid="ios-install-modal-backdrop"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ios-install-modal-title"
        aria-describedby="ios-install-modal-desc"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-primary-200/25 bg-[#10131E] p-5 sm:p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="size-11 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-[#08090D]">
              <Image
                src="/icons/icon-192x192.png"
                alt=""
                width={44}
                height={44}
                aria-hidden="true"
                className="size-full object-cover"
              />
            </div>
            <div>
              <h2
                id="ios-install-modal-title"
                className="text-base font-semibold text-white"
              >
                Install {BRAND.name}
              </h2>
              <p
                id="ios-install-modal-desc"
                className="text-xs text-light-400 mt-0.5"
              >
                Add to your Home Screen in Safari in 2 quick steps.
              </p>
            </div>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={() => setIosModalOpen(false)}
            aria-label="Close install instructions"
            className="inline-flex size-8 items-center justify-center rounded-lg text-light-400 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <ol className="mt-5 space-y-3">
          <li className="flex items-start gap-3 rounded-xl border border-white/10 bg-[#08090D]/80 p-3.5">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-200/15 border border-primary-200/30 text-xs font-bold text-primary-100">
              1
            </span>
            <div className="text-sm text-light-100 leading-relaxed">
              Tap the{" "}
              <span className="inline-flex items-center gap-1 rounded-md bg-white/10 px-1.5 py-0.5 text-xs font-semibold text-white align-middle">
                <Share className="size-3.5 text-sky-400" aria-hidden="true" />
                Share
              </span>{" "}
              button in Safari&apos;s toolbar.
            </div>
          </li>

          <li className="flex items-start gap-3 rounded-xl border border-white/10 bg-[#08090D]/80 p-3.5">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-200/15 border border-primary-200/30 text-xs font-bold text-primary-100">
              2
            </span>
            <div className="text-sm text-light-100 leading-relaxed">
              Scroll down and tap{" "}
              <span className="inline-flex items-center gap-1 rounded-md bg-white/10 px-1.5 py-0.5 text-xs font-semibold text-white align-middle">
                <PlusSquare
                  className="size-3.5 text-primary-200"
                  aria-hidden="true"
                />
                Add to Home Screen
              </span>
              , then tap <strong className="text-white">Add</strong>.
            </div>
          </li>
        </ol>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={() => setIosModalOpen(false)}
            className="rounded-full bg-primary-200 px-4 py-2 text-xs font-bold text-dark-100 hover:bg-primary-200/90 transition-colors cursor-pointer"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
