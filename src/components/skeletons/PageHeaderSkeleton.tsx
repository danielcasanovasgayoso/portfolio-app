import { Skeleton } from "@/components/ui/skeleton";

/** Mirrors <PageHeader>: large title plus action button placeholders. */
export function PageHeaderSkeleton({ actions = 0 }: { actions?: number }) {
  return (
    <div className="mx-auto mb-5 flex h-9 max-w-5xl items-center justify-between px-4 pt-[max(1.5rem,env(safe-area-inset-top))] box-content md:px-8">
      <Skeleton className="h-8 w-40" />
      {actions > 0 && (
        <div className="flex items-center gap-2">
          {Array.from({ length: actions }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-9 rounded-md" />
          ))}
        </div>
      )}
    </div>
  );
}
