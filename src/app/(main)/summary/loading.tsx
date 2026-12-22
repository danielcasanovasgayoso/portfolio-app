import { PageHeaderSkeleton, DashboardSkeleton } from "@/components/skeletons";

export default function DashboardLoading() {
  return (
    <div className="min-h-screen bg-background">
      <main className="pb-nav max-w-5xl mx-auto">
        <PageHeaderSkeleton actions={1} />

        <DashboardSkeleton />
      </main>
    </div>
  );
}
