"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname } from "next/navigation";
import { toast } from "sonner";

import { BRAND } from "@/constants/brand";
import {
  PWA_CHUNK_RELOAD_KEY,
  PWA_INSTALL_DISMISSED_KEY,
  PWA_SW_RELOAD_KEY,
  canAttemptChunkReload,
  isChunkLoadError,
  isInstallBannerSuppressedPath,
  isIosSafari,
  isStandaloneDisplayMode,
} from "@/lib/pwa/platform";

interface BeforeInstallPromptEvent extends Event {
  readonly platforms?: string[];
  readonly userChoice: Promise<{
    outcome: "accepted" | "dismissed";
    platform: string;
  }>;
  prompt(): Promise<void>;
}

export type InstallUiMode = "hidden" | "expanded" | "pill";

export interface PwaContextValue {
  isInstalled: boolean;
  isInstallable: boolean;
  isIosGuideAvailable: boolean;
  bannerVisible: boolean;
  installUiMode: InstallUiMode;
  iosModalOpen: boolean;
  setIosModalOpen: (open: boolean) => void;
  promptInstall: () => Promise<boolean>;
  dismissBanner: () => void;
  isVoiceCallActive: boolean;
  setVoiceCallActive: (active: boolean) => void;
  updatePending: boolean;
}

const SW_UPDATE_INTERVAL_MS = 60 * 60 * 1000; // 60 minutes
const SW_RELOAD_GUARD_MS = 30_000; // 30 seconds
const INSTALL_BANNER_SETTLE_DELAY_MS = 1_500; // 1.5 seconds

const DEFAULT_PWA_CONTEXT: PwaContextValue = {
  isInstalled: false,
  isInstallable: false,
  isIosGuideAvailable: false,
  bannerVisible: false,
  installUiMode: "hidden",
  iosModalOpen: false,
  setIosModalOpen: () => {},
  promptInstall: async () => false,
  dismissBanner: () => {},
  isVoiceCallActive: false,
  setVoiceCallActive: () => {},
  updatePending: false,
};

const PwaContext = createContext<PwaContextValue>(DEFAULT_PWA_CONTEXT);

function readStorageNumber(
  storage: Storage | undefined,
  key: string
): number | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeStorageString(
  storage: Storage | undefined,
  key: string,
  value: string
): void {
  if (!storage) return;
  try {
    storage.setItem(key, value);
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function PwaProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  const [isInstalled, setIsInstalled] = useState(false);
  const [isInstallable, setIsInstallable] = useState(false);
  const [isIosGuideAvailable, setIsIosGuideAvailable] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(true);
  const [bannerSettled, setBannerSettled] = useState(false);
  const [iosModalOpen, setIosModalOpen] = useState(false);
  const [isVoiceCallActive, setIsVoiceCallActiveState] = useState(false);
  const [updatePending, setUpdatePending] = useState(false);

  const deferredPromptRef = useRef<BeforeInstallPromptEvent | null>(null);
  const waitingWorkerRef = useRef<ServiceWorker | null>(null);
  const isVoiceCallActiveRef = useRef(false);
  const hadControllerRef = useRef(false);
  const reloadingRef = useRef(false);
  const notifiedDeferredWorkerRef = useRef<ServiceWorker | null>(null);

  const setVoiceCallActive = useCallback((active: boolean) => {
    isVoiceCallActiveRef.current = active;
    setIsVoiceCallActiveState(active);
  }, []);

  const activateWaitingWorker = useCallback((worker: ServiceWorker) => {
    waitingWorkerRef.current = null;
    notifiedDeferredWorkerRef.current = null;
    setUpdatePending(false);

    toast.info("Updating to the latest version...", {
      id: "pwa-sw-updating",
      duration: 3000,
    });

    try {
      worker.postMessage({ type: "SKIP_WAITING" });
    } catch {
      // Ignore if worker already terminated
    }
  }, []);

  const handleWaitingWorker = useCallback(
    (worker: ServiceWorker | null | undefined) => {
      if (!worker) return;

      if (!isVoiceCallActiveRef.current) {
        activateWaitingWorker(worker);
        return;
      }

      waitingWorkerRef.current = worker;
      setUpdatePending(true);

      if (notifiedDeferredWorkerRef.current !== worker) {
        notifiedDeferredWorkerRef.current = worker;
        toast.info(
          "Update ready — will apply automatically after your interview",
          {
            id: "pwa-sw-deferred",
            duration: 5000,
          }
        );
      }
    },
    [activateWaitingWorker]
  );

  // Auto-apply deferred update as soon as an active voice interview finishes
  useEffect(() => {
    if (isVoiceCallActive) return;
    const waiting = waitingWorkerRef.current;
    if (waiting && waiting.state === "installed") {
      activateWaitingWorker(waiting);
    }
  }, [activateWaitingWorker, isVoiceCallActive]);

  // 1. Service Worker registration, update polling & safe controllerchange reload
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }

    hadControllerRef.current = Boolean(navigator.serviceWorker.controller);

    let registration: ServiceWorkerRegistration | null = null;
    let isUnmounted = false;

    const handleControllerChange = () => {
      // Do not reload on initial first-visit installation when there was no prior controller
      if (!hadControllerRef.current) {
        hadControllerRef.current = true;
        return;
      }

      if (reloadingRef.current) return;

      const now = Date.now();
      const lastSwReload = readStorageNumber(
        window.sessionStorage,
        PWA_SW_RELOAD_KEY
      );
      if (lastSwReload !== null && now - lastSwReload < SW_RELOAD_GUARD_MS) {
        return;
      }

      reloadingRef.current = true;
      writeStorageString(window.sessionStorage, PWA_SW_RELOAD_KEY, String(now));
      window.location.reload();
    };

    navigator.serviceWorker.addEventListener(
      "controllerchange",
      handleControllerChange
    );

    const watchRegistration = (reg: ServiceWorkerRegistration) => {
      if (reg.waiting && navigator.serviceWorker.controller) {
        handleWaitingWorker(reg.waiting);
      }

      reg.addEventListener("updatefound", () => {
        const newWorker = reg.installing;
        if (!newWorker) return;

        newWorker.addEventListener("statechange", () => {
          if (
            newWorker.state === "installed" &&
            navigator.serviceWorker.controller
          ) {
            handleWaitingWorker(newWorker);
          }
        });
      });
    };

    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then((reg) => {
        if (isUnmounted) return;
        registration = reg;
        watchRegistration(reg);
        void reg.update().catch(() => {});
      })
      .catch((err) => {
        console.warn("[PWA] Service Worker registration failed:", err);
      });

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible" && registration) {
        void registration.update().catch(() => {});
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    const intervalId = window.setInterval(() => {
      if (registration) {
        void registration.update().catch(() => {});
      }
    }, SW_UPDATE_INTERVAL_MS);

    return () => {
      isUnmounted = true;
      navigator.serviceWorker.removeEventListener(
        "controllerchange",
        handleControllerChange
      );
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.clearInterval(intervalId);
    };
  }, [handleWaitingWorker]);

  // 2. Platform detection, beforeinstallprompt & appinstalled lifecycle
  useEffect(() => {
    if (typeof window === "undefined") return;

    const standalone = isStandaloneDisplayMode();
    setIsInstalled(standalone);

    const ios = isIosSafari(
      window.navigator.userAgent,
      window.navigator.maxTouchPoints ?? 0
    );
    setIsIosGuideAvailable(!standalone && ios);

    const dismissedInSession = readStorageNumber(
      window.sessionStorage,
      PWA_INSTALL_DISMISSED_KEY
    );
    setBannerDismissed(dismissedInSession !== null);

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      deferredPromptRef.current = event as BeforeInstallPromptEvent;
      setIsInstallable(true);
    };

    const handleAppInstalled = () => {
      deferredPromptRef.current = null;
      setIsInstallable(false);
      setIsIosGuideAvailable(false);
      setIsInstalled(true);
      setIosModalOpen(false);
      toast.success(`${BRAND.name} installed!`, {
        id: "pwa-installed",
      });
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    let mediaQuery: MediaQueryList | null = null;
    const handleDisplayModeChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        setIsInstalled(true);
        setIsInstallable(false);
        setIsIosGuideAvailable(false);
        setIosModalOpen(false);
      }
    };

    try {
      mediaQuery = window.matchMedia("(display-mode: standalone)");
      mediaQuery.addEventListener("change", handleDisplayModeChange);
    } catch {
      mediaQuery = null;
    }

    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt
      );
      window.removeEventListener("appinstalled", handleAppInstalled);
      mediaQuery?.removeEventListener("change", handleDisplayModeChange);
    };
  }, []);

  // 3. ChunkLoadError self-healer across stale deployments
  useEffect(() => {
    if (typeof window === "undefined") return;

    const recoverFromChunkError = (candidate: unknown) => {
      if (!isChunkLoadError(candidate)) return;

      const now = Date.now();
      const lastReload = readStorageNumber(
        window.sessionStorage,
        PWA_CHUNK_RELOAD_KEY
      );
      if (!canAttemptChunkReload(now, lastReload, 60_000)) {
        return;
      }

      writeStorageString(
        window.sessionStorage,
        PWA_CHUNK_RELOAD_KEY,
        String(now)
      );

      try {
        navigator.serviceWorker?.controller?.postMessage({
          type: "CLEAR_RUNTIME_CACHES",
        });
      } catch {
        // Ignore messaging failures
      }

      const clearCachesAndReload = async () => {
        try {
          if ("caches" in window) {
            const keys = await window.caches.keys();
            await Promise.all(
              keys
                .filter((key) => key.startsWith("prep-assets-"))
                .map((key) => window.caches.delete(key))
            );
          }
        } catch {
          // Ignore cache deletion errors
        } finally {
          window.location.reload();
        }
      };

      void clearCachesAndReload();
    };

    const handleError = (event: ErrorEvent) => {
      recoverFromChunkError(event.error ?? event.message);
    };

    const handleRejection = (event: PromiseRejectionEvent) => {
      recoverFromChunkError(event.reason);
    };

    window.addEventListener("error", handleError);
    window.addEventListener("unhandledrejection", handleRejection);

    return () => {
      window.removeEventListener("error", handleError);
      window.removeEventListener("unhandledrejection", handleRejection);
    };
  }, []);

  const isSuppressedPath = isInstallBannerSuppressedPath(pathname);
  const canShowInstallUi =
    (isInstallable || isIosGuideAvailable) &&
    !isInstalled &&
    !isSuppressedPath &&
    !isVoiceCallActive;
  const canShowBanner = canShowInstallUi && !bannerDismissed;

  // Settle delay (1.5s) before sliding in the proactive install notification
  useEffect(() => {
    if (!canShowBanner) {
      setBannerSettled(false);
      return;
    }

    const timer = window.setTimeout(() => {
      setBannerSettled(true);
    }, INSTALL_BANNER_SETTLE_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [canShowBanner]);

  const installUiMode: InstallUiMode = !canShowInstallUi
    ? "hidden"
    : !bannerDismissed
      ? bannerSettled
        ? "expanded"
        : "hidden"
      : "pill";

  const dismissBanner = useCallback(() => {
    setBannerDismissed(true);
    setBannerSettled(false);
    if (typeof window !== "undefined") {
      writeStorageString(
        window.sessionStorage,
        PWA_INSTALL_DISMISSED_KEY,
        String(Date.now())
      );
    }
  }, []);

  const promptInstall = useCallback(async (): Promise<boolean> => {
    if (isInstalled) return false;

    const deferred = deferredPromptRef.current;
    if (deferred) {
      try {
        await deferred.prompt();
        const choice = await deferred.userChoice;
        deferredPromptRef.current = null;
        setIsInstallable(false);

        if (choice.outcome === "accepted") {
          setIsInstalled(true);
          return true;
        }
        return false;
      } catch {
        return false;
      }
    }

    if (isIosGuideAvailable) {
      setIosModalOpen(true);
      return false;
    }

    return false;
  }, [isInstalled, isIosGuideAvailable]);

  const value = useMemo<PwaContextValue>(
    () => ({
      isInstalled,
      isInstallable,
      isIosGuideAvailable,
      bannerVisible: installUiMode === "expanded",
      installUiMode,
      iosModalOpen,
      setIosModalOpen,
      promptInstall,
      dismissBanner,
      isVoiceCallActive,
      setVoiceCallActive,
      updatePending,
    }),
    [
      dismissBanner,
      installUiMode,
      iosModalOpen,
      isInstallable,
      isInstalled,
      isIosGuideAvailable,
      isVoiceCallActive,
      promptInstall,
      setVoiceCallActive,
      updatePending,
    ]
  );

  return <PwaContext.Provider value={value}>{children}</PwaContext.Provider>;
}

export function usePwa(): PwaContextValue {
  return useContext(PwaContext);
}
