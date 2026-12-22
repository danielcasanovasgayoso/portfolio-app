import { SubPageMain } from "@/components/layout/PageHeader";
import {
  ChartCardSkeleton,
  DataCardSkeleton,
  SubPageHeaderSkeleton,
} from "@/components/skeletons";
import { Skeleton } from "@/components/ui/skeleton";

export default function AssetDetailLoading() {
  return (
    <div className="min-h-screen pb-nav">
      <SubPageHeaderSkeleton actions={1} />

      <SubPageMain>
        {/* Value and gain */}
        <div className="rounded-xl bg-card p-5 shadow-ambient">
          <div className="flex items-start justify-between">
            <Skeleton className="mt-2 h-3 w-28" />
            <Skeleton className="h-9 w-24" />
          </div>
          <Skeleton className="mt-1 h-10 w-52" />
          <Skeleton className="mt-3 h-4 w-40" />
        </div>
        <div className="grid items-start gap-4 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <ChartCardSkeleton />
          <div className="space-y-4">
            <DataCardSkeleton rows={5} />
            <DataCardSkeleton rows={5} />
          </div>
        </div>
      </SubPageMain>
    </div>
  );
}
