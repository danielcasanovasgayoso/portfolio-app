import { PageHeaderSkeleton, WalletSkeleton } from "@/components/skeletons";

export default function WalletLoading() {
  return (
    <div className="min-h-screen bg-background">
      <main className="pb-nav max-w-5xl mx-auto">
        <PageHeaderSkeleton actions={2} />

        <WalletSkeleton />
      </main>
    </div>
  );
}
