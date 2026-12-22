import { Skeleton } from "@/components/ui/skeleton";
import { ListSkeleton } from "./ListSkeleton";

/** Mirrors the transactions screen: type chips, selectors, count and rows. */
export function TransactionsSkeleton() {
  return (
    <div className="space-y-4">
      <div className="space-y-3">
        <div className="flex gap-2 overflow-hidden py-0.5">
          {["w-24", "w-20", "w-36", "w-32", "w-24", "w-24"].map((width, i) => (
            <Skeleton key={i} className={`h-9 shrink-0 rounded-full ${width}`} />
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <Skeleton className="col-span-2 h-11 md:col-span-1" />
          <Skeleton className="h-11" />
          <Skeleton className="h-11" />
        </div>
        <div className="flex h-9 items-center">
          <Skeleton className="h-4 w-32" />
        </div>
      </div>
      <ListSkeleton rows={8} />
    </div>
  );
}
