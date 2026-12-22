import { Skeleton } from "@/components/ui/skeleton";
import {
  PageHeaderSkeleton,
  PortfolioSummarySkeleton,
  PortfolioAllocationBreakdownSkeleton,
  PortfolioSectionSkeleton,
} from "@/components/skeletons";

export default function InvestmentsLoading() {
  return (
    <div className="min-h-screen bg-background">
      <main className="pb-nav max-w-5xl mx-auto">
        <PageHeaderSkeleton actions={3} />

        <div className="px-4 md:px-8 mb-4">
          <PortfolioSummarySkeleton />
        </div>

        {/* Quick links row */}
        <div className="px-4 md:px-8 mb-6 flex gap-2 sm:gap-3">
          <Skeleton className="h-16 sm:h-12 flex-1 rounded-lg" />
          <Skeleton className="h-16 sm:h-12 flex-1 rounded-lg" />
          <Skeleton className="h-16 sm:h-12 flex-1 rounded-lg" />
        </div>

        <div className="px-4 md:px-8 mb-8">
          <PortfolioAllocationBreakdownSkeleton />
        </div>

        <PortfolioSectionSkeleton />
        <PortfolioSectionSkeleton />
      </main>
    </div>
  );
}
