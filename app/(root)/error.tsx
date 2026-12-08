"use client";

import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { StatusPageShell } from "@/app/components/StatusPageShell";

interface AuthenticatedErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function AuthenticatedError({
  error,
  reset,
}: AuthenticatedErrorProps) {
  useEffect(() => {
    console.error("Authenticated section error:", error);
  }, [error]);

  return (
    <StatusPageShell
      icon={<AlertTriangle className="size-8" />}
      badge="Unexpected Error"
      title="We couldn't load this view"
      description="Something went wrong while rendering this section. Your data is safe — try reloading or head back to your dashboard."
      primaryAction={{
        label: "Try Again",
        onClick: reset,
      }}
      secondaryAction={{
        label: "Go to Dashboard",
        href: "/",
      }}
      referenceCode={error.digest ? `REF_${error.digest}` : "ERR_RUNTIME"}
      showBrand={false}
      compact
    />
  );
}
