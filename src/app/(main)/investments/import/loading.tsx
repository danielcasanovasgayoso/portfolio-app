import { SubPageMain } from "@/components/layout/PageHeader";
import { SubPageHeaderSkeleton } from "@/components/skeletons";
import { Skeleton } from "@/components/ui/skeleton";

export default function ImportLoading() {
  return (
    <div className="min-h-screen pb-nav">
      <SubPageHeaderSkeleton />
      <SubPageMain>
        {/* Mirrors GmailConnectCard */}
        <div className="space-y-4 rounded-xl bg-card p-5 shadow-ambient">
          <div className="space-y-2">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-4 w-64" />
          </div>
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-11 w-36 rounded-xl" />
        </div>
      </SubPageMain>
    </div>
  );
}
