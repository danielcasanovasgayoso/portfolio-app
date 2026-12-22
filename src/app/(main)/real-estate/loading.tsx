import { PageHeaderSkeleton, RealEstateSkeleton } from "@/components/skeletons";

export default function RealEstateLoading() {
  return (
    <div className="min-h-screen bg-background">
      <main className="pb-nav max-w-5xl mx-auto">
        <PageHeaderSkeleton actions={1} />

        <RealEstateSkeleton />
      </main>
    </div>
  );
}
