import { cn } from "@/lib/utils";

const TONES = {
  success: "bg-gain-muted text-gain",
  warning: "bg-amber-500/10 text-amber-800 dark:text-amber-200",
  error: "bg-destructive/10 text-destructive",
} as const;

/** Message block that states the outcome or a problem of the current screen. */
export function Notice({
  tone,
  className,
  children,
}: {
  tone: keyof typeof TONES;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div role="status" className={cn("rounded-md p-3 text-sm", TONES[tone], className)}>
      {children}
    </div>
  );
}
