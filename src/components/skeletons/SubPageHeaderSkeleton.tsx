import { Skeleton } from "@/components/ui/skeleton";

/**
 * Mirrors <SubPageHeader>: sticky compact bar with back button + title,
 * plus optional action button placeholders on the right.
 */
export function SubPageHeaderSkeleton({ actions = 0 }: { actions?: number }) {
  return (
    <header className="sticky top-0 z-50 bg-background border-b border-border py-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
      <div className="mx-auto flex h-10 max-w-5xl items-center justify-between gap-3 px-4 md:px-8">
        <div className="flex min-w-0 items-center gap-4">
          <Skeleton className="h-6 w-6" />
          <Skeleton className="h-6 w-40" />
        </div>
        {actions > 0 && (
          <div className="flex shrink-0 items-center gap-2">
            {Array.from({ length: actions }).map((_, i) => (
              <Skeleton key={i} className="h-9 w-9" />
            ))}
          </div>
        )}
      </div>
    </header>
  );
}
