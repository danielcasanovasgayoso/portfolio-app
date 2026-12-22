import { Skeleton } from "@/components/ui/skeleton";
import { ChartCardSkeleton, ListSkeleton } from "./ListSkeleton";

/** Mirrors the wallet screen: balance hero, evolution chart, movement rows. */
export function WalletSkeleton() {
  return (
    <div className="space-y-6 px-4 md:px-8">
      <article className="dark bg-hero-gradient rounded-xl border-0 shadow-ambient p-5 sm:p-8">
        <Skeleton className="mb-3 h-3 w-28" />
        <Skeleton className="mb-5 h-10 w-48 sm:h-12 md:h-14" />
        <div className="grid grid-cols-2 divide-x divide-white/10">
          <div className="min-w-0 space-y-2 pr-4">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-4 w-24" />
          </div>
          <div className="min-w-0 space-y-2 pl-4">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-4 w-24" />
          </div>
        </div>
      </article>

      <ChartCardSkeleton />

      <div className="space-y-3 pt-2">
        <Skeleton className="ml-1 h-6 w-32" />
        <ListSkeleton rows={5} />
      </div>
    </div>
  );
}
