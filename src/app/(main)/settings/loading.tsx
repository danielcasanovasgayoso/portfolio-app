import { PageHeaderSkeleton } from "@/components/skeletons";
import { Skeleton } from "@/components/ui/skeleton";

export default function SettingsLoading() {
  return (
    <div className="min-h-screen pb-nav">
      <PageHeaderSkeleton />

      <main className="mx-auto max-w-5xl space-y-6 px-4 md:px-8">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="space-y-2">
            <Skeleton className="h-3 w-24 ml-2" />
            <Skeleton className="h-20 w-full rounded-xl" />
          </div>
        ))}
      </main>
    </div>
  );
}
