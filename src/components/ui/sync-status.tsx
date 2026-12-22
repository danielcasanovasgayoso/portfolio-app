import { AlertCircle, Check } from "lucide-react";
import { cn } from "@/lib/utils";

/** Outcome of a sync, next to the button that started it. */
export function SyncStatus({
  tone,
  className,
  children,
}: {
  tone: "progress" | "success" | "error";
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      role="status"
      className={cn(
        "flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium whitespace-nowrap",
        tone === "progress" && "bg-primary/10 text-primary-text tabular-nums",
        tone === "success" && "bg-gain-muted text-gain",
        tone === "error" && "bg-loss-muted text-loss",
        className
      )}
    >
      {tone === "success" && <Check aria-hidden className="h-3.5 w-3.5" />}
      {tone === "error" && <AlertCircle aria-hidden className="h-3.5 w-3.5" />}
      {children}
    </span>
  );
}
