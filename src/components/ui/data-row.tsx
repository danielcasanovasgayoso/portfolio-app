import { cn } from "@/lib/utils";

interface DataRowProps {
  label: React.ReactNode;
  /** Explanation under the label. */
  hint?: React.ReactNode;
  children: React.ReactNode;
  /** Emphasize the row (totals). */
  strong?: boolean;
  /** Blur the value in privacy mode. */
  sensitive?: boolean;
  /** Let a long text value take several lines instead of one. */
  wrap?: boolean;
  /** Classes for the value, e.g. a gain/loss color. */
  valueClassName?: string;
}

/** Label on the left, value on the right. Goes inside a <dl>. */
export function DataRow({
  label,
  hint,
  children,
  strong,
  sensitive,
  wrap,
  valueClassName,
}: DataRowProps) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-border py-2.5 text-sm last:border-0">
      <dt className={cn("min-w-0", strong ? "font-semibold" : "text-muted-foreground")}>
        {label}
        {hint && <span className="mt-0.5 block text-xs font-normal text-muted-foreground">{hint}</span>}
      </dt>
      <dd
        className={cn(
          "text-right tabular-nums",
          wrap ? "min-w-0" : "shrink-0 whitespace-nowrap",
          strong ? "font-bold" : "font-semibold",
          sensitive && "sensitive-amount",
          valueClassName
        )}
      >
        {children}
      </dd>
    </div>
  );
}
