"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Wrench } from "lucide-react";
import { StatusPageShell } from "@/app/components/StatusPageShell";

export default function MaintenancePage() {
  const router = useRouter();
  const [checking, setChecking] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  async function handleCheckAgain() {
    setChecking(true);
    setStatusNote(null);

    try {
      const response = await fetch("/api/health", { cache: "no-store" });
      if (response.ok) {
        const data = (await response.json()) as {
          ok?: boolean;
          maintenance?: boolean;
        };
        if (data.ok && !data.maintenance) {
          router.push("/");
          router.refresh();
          return;
        }
      }
      setStatusNote(
        "Still wrapping up maintenance — please try again in a minute."
      );
    } catch {
      setStatusNote(
        "Couldn't reach the status check right now. Please try again shortly."
      );
    } finally {
      setChecking(false);
    }
  }

  return (
    <main id="main-content">
      <StatusPageShell
        icon={<Wrench className="size-8" />}
        badge="Scheduled Maintenance"
        title="We're tuning the interview engine"
        description="We're performing a brief maintenance update to keep voice sessions fast and reliable. We'll be back shortly."
        primaryAction={{
          label: checking ? "Checking..." : "Check Again",
          onClick: handleCheckAgain,
          loading: checking,
        }}
        referenceCode="ERR_MAINTENANCE"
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
