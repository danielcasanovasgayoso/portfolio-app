import { Skeleton } from "@/components/ui/skeleton";

/** Mirrors the grouped lists: one card with a divided row per item. */
export function ListSkeleton({ rows, icon = false }: { rows: number; icon?: boolean }) {
  return (
    <div className="divide-y divide-border overflow-hidden rounded-xl bg-card shadow-ambient">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-4">
          {icon && <Skeleton className="h-10 w-10 shrink-0" />}
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-4 w-3/5" />
            <Skeleton className="h-3 w-2/5" />
          </div>
          <div className="flex shrink-0 flex-col items-end space-y-2">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-3 w-12" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Mirrors a card with a title and label/value rows. */
export function DataCardSkeleton({ rows }: { rows: number }) {
  return (
    <div className="rounded-xl bg-card p-5 shadow-ambient">
      <Skeleton className="mb-3 h-5 w-32" />
      <div className="divide-y divide-border">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex items-center justify-between gap-4 py-3">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-4 w-20" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Mirrors a card with a chart: title, change, timeframes and plot. */
export function ChartCardSkeleton() {
  return (
    <div className="space-y-4 rounded-xl bg-card p-5 shadow-ambient">
      <Skeleton className="h-5 w-32" />
      <Skeleton className="h-6 w-36" />
      <Skeleton className="h-10 w-full sm:max-w-md" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}
