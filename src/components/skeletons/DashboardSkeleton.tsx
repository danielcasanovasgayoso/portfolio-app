import { Skeleton } from "@/components/ui/skeleton";
import { ListSkeleton } from "./ListSkeleton";

/** Mirrors the dashboard: net-worth hero with chart and one row per domain. */
export function DashboardSkeleton() {
  return (
    <div className="space-y-6 px-4 md:px-8">
      <article className="dark bg-hero-gradient rounded-xl border-0 shadow-ambient p-5 sm:p-8">
        <Skeleton className="mb-3 h-3 w-32" />
        <Skeleton className="mb-4 h-10 w-56 sm:h-12 md:h-14" />
        <div className="mb-5 flex gap-1.5">
          {[...Array(3)].map((_, i) => (
            <Skeleton key={i} className="h-8 w-24 rounded-full" />
          ))}
        </div>
        <div className="space-y-4">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-10 w-full sm:max-w-md" />
          <Skeleton className="h-64 w-full" />
        </div>
      </article>
      <ListSkeleton rows={3} icon />
    </div>
  );
}
