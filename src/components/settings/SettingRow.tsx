import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface SettingRowProps {
  icon: LucideIcon;
  label: string;
  description?: string;
  /** Control on the right, for short ones. */
  right?: React.ReactNode;
  /** Control under the text, for wide ones. */
  children?: React.ReactNode;
  destructive?: boolean;
}

export function SettingRow({
  icon: Icon,
  label,
  description,
  right,
  children,
  destructive = false,
}: SettingRowProps) {
  return (
    <div className="px-4 py-3.5 sm:px-5">
      {/* On narrow screens the control moves under the text instead of squeezing it */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div
          className={cn(
            "flex h-10 w-10 shrink-0 items-center justify-center rounded-md",
            destructive ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary-text"
          )}
        >
          <Icon className="h-5 w-5" aria-hidden />
        </div>
        <div className="min-w-28 flex-1">
          {/* anywhere: an email address has no spaces to break at */}
          <p
            className={cn(
              "text-sm leading-tight font-semibold [overflow-wrap:anywhere]",
              destructive && "text-destructive"
            )}
          >
            {label}
          </p>
          {description && (
            <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
          )}
        </div>
        {right && <div className="ml-auto shrink-0">{right}</div>}
      </div>
      {children && <div className="mt-3">{children}</div>}
    </div>
  );
}

interface SettingSectionProps {
  title: string;
  children: React.ReactNode;
}

export function SettingSection({ title, children }: SettingSectionProps) {
  return (
    <section>
      <h2 className="label-sm px-1 pb-2">{title}</h2>
      <div className="divide-y divide-border overflow-hidden rounded-xl bg-card shadow-ambient">
        {children}
      </div>
    </section>
  );
}
