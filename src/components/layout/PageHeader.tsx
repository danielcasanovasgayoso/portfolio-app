import Link from "next/link";
import { ArrowLeft } from "lucide-react";

// Single header pattern for the whole app (documented in docs/NAVIGATION.md):
//
// - Root pages (the 5 bottom-nav tabs) use <PageHeader>: a large title with
//   optional action buttons, no back button — the bottom nav is the way out.
// - Sub pages use <SubPageHeader>: a sticky compact bar with a back link to an
//   EXPLICIT parent href (never router.back(), so the destination is always
//   predictable regardless of how the page was reached), the title, and
//   optional actions.

interface PageHeaderProps {
  title: string;
  actions?: React.ReactNode;
}

export function PageHeader({ title, actions }: PageHeaderProps) {
  return (
    <div className="flex justify-between items-center px-4 md:px-8 pt-[max(1.5rem,env(safe-area-inset-top))] mb-5 max-w-5xl mx-auto">
      <h1 className="text-[1.75rem] font-bold tracking-tight">{title}</h1>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

interface SubPageHeaderProps {
  title: string;
  /** Explicit parent route this page returns to. */
  backHref: string;
  /** Accessible label for the back link, e.g. "Volver a inversiones". */
  backLabel: string;
  actions?: React.ReactNode;
}

export function SubPageHeader({
  title,
  backHref,
  backLabel,
  actions,
}: SubPageHeaderProps) {
  return (
    <header className="sticky top-0 z-50 bg-background border-b border-border py-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
      <div className="flex items-center justify-between gap-3 max-w-5xl mx-auto px-4 md:px-8">
        <div className="flex items-center gap-2 min-w-0">
          <Link
            href={backHref}
            aria-label={backLabel}
            className="-ml-2 inline-flex shrink-0 items-center justify-center h-10 w-10 rounded-md hover:bg-muted transition-colors"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="min-w-0 text-lg leading-tight font-bold tracking-tight text-foreground line-clamp-2">
            {title}
          </h1>
        </div>
        {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
      </div>
    </header>
  );
}

/** Content column of the sub pages, aligned with <SubPageHeader>. */
export function SubPageMain({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-5xl space-y-4 px-4 py-4 md:px-8">{children}</main>
  );
}
