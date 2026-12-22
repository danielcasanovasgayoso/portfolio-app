import { SubPageMain } from "@/components/layout/PageHeader";
import { SubPageHeaderSkeleton } from "@/components/skeletons";
import { Skeleton } from "@/components/ui/skeleton";

export default function TaxLoading() {
  return (
    <div className="min-h-screen pb-nav">
      <SubPageHeaderSkeleton />
      <SubPageMain>
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-36 w-full rounded-xl" />
          <Skeleton className="h-36 w-full rounded-xl" />
        </div>
        <Skeleton className="h-96 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </SubPageMain>
    </div>
  );
}
