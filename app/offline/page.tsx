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
    setStatusNote(null);

    try {
      const response = await fetch("/api/health", { cache: "no-store" });
      if (response.ok) {
        reconnect();
        return;
      }
      setStatusNote(
        "Still unable to reach the server. Please check your connection and try again."
      );
    } catch {
      setStatusNote(
        "You still appear to be offline. Reconnect to Wi-Fi or mobile data and try again."
      );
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
        description="Live AI voice interviews and scoring require an active internet connection. Once you're back online, this page will reload automatically."
        primaryAction={{
          label: retrying ? "Checking Connection..." : "Try Again",
          onClick: handleTryAgain,
          loading: retrying,
        }}
        referenceCode="ERR_OFFLINE"
      >
        {statusNote && (
          <p
            role="status"
            aria-live="polite"
            className="text-xs sm:text-sm text-primary-200 bg-primary-200/10 border border-primary-200/25 rounded-xl px-4 py-2.5"
          >
            {statusNote}
          </p>
        )}
      </StatusPageShell>
    </main>
  );
}
