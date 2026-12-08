"use client";

import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { StatusPageShell } from "@/app/components/StatusPageShell";

interface ErrorBoundaryProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function RootError({ error, reset }: ErrorBoundaryProps) {
  useEffect(() => {
    console.error("Unhandled route error:", error);
  }, [error]);

  return (
    <main id="main-content">
      <StatusPageShell
        icon={<AlertTriangle className="size-8" />}
        badge="Unexpected Error"
        title="Something went wrong"
        description="We hit an unexpected snag while loading this page. Your interviews and progress are safe — try again or return to your dashboard."
        primaryAction={{
          label: "Try Again",
          onClick: reset,
        }}
        secondaryAction={{
          label: "Go to Dashboard",
          href: "/",
        }}
        referenceCode={error.digest ? `REF_${error.digest}` : "ERR_RUNTIME"}
      />
    </main>
  );
}
