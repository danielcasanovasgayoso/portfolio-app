import { SubPageMain } from "@/components/layout/PageHeader";
import {
  ChartCardSkeleton,
  DataCardSkeleton,
  SubPageHeaderSkeleton,
} from "@/components/skeletons";

export default function PortfolioChartLoading() {
  return (
    <div className="min-h-screen pb-nav">
      <SubPageHeaderSkeleton />
      <SubPageMain>
        <ChartCardSkeleton />
        <DataCardSkeleton rows={4} />
        <DataCardSkeleton rows={6} />
      </SubPageMain>
    </div>
  );
}
