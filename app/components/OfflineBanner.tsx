"use client";

import { useEffect, useRef, useState } from "react";
import { Wifi, WifiOff } from "lucide-react";

type ConnectivityState = "online" | "offline" | "reconnected";

export function OfflineBanner() {
  const [state, setState] = useState<ConnectivityState>("online");
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;

    if (!navigator.onLine) {
      setState("offline");
    }

    const handleOffline = () => {
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      setState("offline");
    };

    const handleOnline = () => {
      setState((prev) => {
        if (prev === "offline") {
          reconnectTimerRef.current = setTimeout(() => {
            setState("online");
            reconnectTimerRef.current = null;
          }, 4000);
          return "reconnected";
        }
        return "online";
      });
    };

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);

    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
      }
    };
  }, []);

  if (state === "online") {
    return null;
  }

  const isOffline = state === "offline";

  return (
    <div
      role="status"
      aria-live="polite"
      className={`sticky top-0 z-50 w-full border-b px-4 py-2.5 text-sm no-print ${
        isOffline
          ? "border-amber-400/30 bg-amber-950/90 text-amber-100"
          : "border-emerald-400/30 bg-emerald-950/90 text-emerald-100"
      }`}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-center gap-2 text-center">
        {isOffline ? (
          <WifiOff className="size-4 shrink-0" aria-hidden="true" />
        ) : (
          <Wifi className="size-4 shrink-0" aria-hidden="true" />
        )}
        <span>
          {isOffline
            ? "You're offline. Check your internet connection — we'll reconnect automatically."
            : "You're back online."}
        </span>
      </div>
    </div>
  );
}

export default OfflineBanner;
