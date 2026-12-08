import { FileQuestion } from "lucide-react";
import { StatusPageShell } from "@/app/components/StatusPageShell";

export default function NotFound() {
  return (
    <StatusPageShell
      icon={<FileQuestion className="size-8" />}
      badge="404 · Not Found"
      title="Page not found"
      description="This interview or link may have moved or been removed. Head back to your dashboard or start a fresh mock interview."
      primaryAction={{
        label: "Back to Dashboard",
        href: "/",
      }}
      secondaryAction={{
        label: "Create Mock Interview",
        href: "/interview",
      }}
      referenceCode="ERR_NOT_FOUND"
    />
  );
}
