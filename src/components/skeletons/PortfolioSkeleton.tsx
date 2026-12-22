import { Skeleton } from "@/components/ui/skeleton";
import { ListSkeleton } from "./ListSkeleton";

export function PortfolioSummarySkeleton() {
  return (
    <article className="dark bg-hero-gradient rounded-xl border-0 shadow-ambient p-5 sm:p-8 h-full">
      {/* Header: label + chevron */}
      <div className="mb-3 flex items-center justify-between">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-4 w-4 rounded" />
      </div>

      {/* Main value */}
      <Skeleton className="h-10 w-56 sm:h-12 md:h-14" />
      <Skeleton className="mt-2 mb-5 h-3 w-32" />

      {/* Invested / gain columns mirroring the live card layout */}
      <div className="grid grid-cols-2 divide-x divide-white/10">
        <div className="min-w-0 space-y-2 pr-4">
          <Skeleton className="h-3 w-16" />
          <Skeleton className="h-4 w-24" />
        </div>
        <div className="min-w-0 space-y-2 pl-4">
          <Skeleton className="h-3 w-16" />
          <Skeleton className="h-4 w-28" />
        </div>
      </div>
    </article>
  );
}

export function PortfolioAllocationBreakdownSkeleton() {
  const rows = [
    { nameWidth: "10rem", barWidth: "80%" },
    { nameWidth: "13rem", barWidth: "60%" },
    { nameWidth: "8rem", barWidth: "50%" },
    { nameWidth: "11rem", barWidth: "33%" },
  ];

  return (
    <article className="bg-card rounded-xl shadow-ambient p-5 sm:p-8">
      <div className="flex items-center justify-between mb-6">
        <Skeleton className="h-3 w-32" />
      </div>

      <ul className="space-y-3.5">
        {rows.map((row, index) => (
          <li
            key={index}
            className="grid grid-cols-[minmax(0,1fr)_5rem_3.5rem] items-center gap-3 sm:grid-cols-[minmax(14rem,1fr)_minmax(12rem,0.9fr)_3.5rem_8rem] sm:gap-4"
          >
            <Skeleton
              className="h-4 max-w-full"
              style={{ width: row.nameWidth }}
            />
            <div className="relative h-1.5 min-w-0 overflow-hidden rounded-full bg-muted/50">
              <Skeleton
                className="absolute inset-y-0 left-0 rounded-full"
                style={{ width: row.barWidth }}
              />
            </div>
            <Skeleton className="h-4 w-10 justify-self-end" />
            <Skeleton className="hidden h-4 w-24 justify-self-end sm:block" />
          </li>
        ))}
      </ul>
    </article>
  );
}

export function PortfolioSectionSkeleton() {
  return (
    <div className="mb-8 px-4 md:px-8">
      <div className="flex items-end justify-between gap-4 px-1 pb-3">
        <div className="space-y-1.5">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-3 w-20" />
        </div>
        <div className="flex flex-col items-end space-y-1.5">
          <Skeleton className="h-5 w-28" />
          <Skeleton className="h-3 w-24" />
        </div>
      </div>
      <ListSkeleton rows={3} />
    </div>
  );
}
