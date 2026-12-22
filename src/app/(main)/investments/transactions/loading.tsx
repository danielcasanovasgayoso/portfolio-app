import { SubPageMain } from "@/components/layout/PageHeader";
import { SubPageHeaderSkeleton, TransactionsSkeleton } from "@/components/skeletons";

export default function TransactionsLoading() {
  return (
    <div className="min-h-screen pb-nav">
      <SubPageHeaderSkeleton />
      <SubPageMain>
        <TransactionsSkeleton />
      </SubPageMain>
    </div>
  );
}
