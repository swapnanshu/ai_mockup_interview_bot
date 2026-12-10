"use client";

import { useCallback, useEffect, useState } from "react";
import { WifiOff } from "lucide-react";
import { StatusPageShell } from "@/app/components/StatusPageShell";

export default function OfflinePage() {
  const [retrying, setRetrying] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const reconnect = useCallback(() => {
    if (window.location.pathname === "/offline") {
      window.location.assign("/");
      return;
    }
    window.location.reload();
  }, []);

  useEffect(() => {
    function handleOnline() {
      setStatusNote("Connection restored — reloading...");
      reconnect();
    }

    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener("online", handleOnline);
    };
  }, [reconnect]);

  async function handleTryAgain() {
    setRetrying(true);

    try {
      const response = await fetch("/api/health", { cache: "no-store" });
      if (response.ok) {
        setStatusNote("Connection restored — reloading...");
        reconnect();
        return;
      }
      setStatusNote("Server unreachable. Try again shortly.");
    } catch {
      setStatusNote("Still offline — check your connection.");
    } finally {
      setRetrying(false);
    }
  }

  return (
    <main id="main-content">
      <StatusPageShell
        icon={<WifiOff className="size-8" />}
        badge="Offline"
        title="You're Offline"
        description="Live AI voice interviews require an internet connection. This page will reload automatically once you're back online."
        primaryAction={{
          label: retrying ? "Checking..." : "Try Again",
          onClick: handleTryAgain,
          loading: retrying,
        }}
        referenceCode="ERR_OFFLINE"
      >
        <div
          role="status"
          aria-live="polite"
          className="flex h-6 w-full items-center justify-center"
        >
          <p
            className={`text-xs sm:text-sm text-primary-200 transition-opacity duration-150 ${
              statusNote ? "opacity-100" : "opacity-0"
            }`}
          >
            {statusNote ?? "\u00A0"}
          </p>
        </div>
      </StatusPageShell>
    </main>
  );
}
