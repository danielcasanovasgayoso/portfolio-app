import { useTranslations } from "next-intl";
import { useFormatters } from "@/lib/use-formatters";

/** One holding's slice of the portfolio, by market value. */
export interface AllocationItem {
  id: string;
  /** Holding name (already resolved). */
  name: string;
  /** Market value of this holding. */
  value: number;
  /** Bar + accent color (matches the holding card's stripe). */
  color: string;
}

interface AllocationBreakdownProps {
  items: AllocationItem[];
}

/**
 * A per-holding "allocation by weight" list: each asset gets a full-width track
 * with a colored pill sized to its share of net worth, sorted largest first.
 * Makes relative sizing — e.g. an oversized cash position — scannable instantly.
 */
export function AllocationBreakdown({ items }: AllocationBreakdownProps) {
  const { formatCurrency, formatWeight } = useFormatters();
  const t = useTranslations("portfolio");

  const total = items.reduce((sum, i) => sum + i.value, 0);
  if (total <= 0 || items.length === 0) return null;

  const rows = items
    .map((i) => ({ ...i, weight: i.value / total }))
    .sort((a, b) => b.weight - a.weight);

  return (
    <article className="rounded-xl bg-card p-5 shadow-ambient sm:p-8">
      <h2 className="label-sm mb-5">{t("allocationByWeight")}</h2>

      {/* Phones: name and weight over a full-width bar, so names are readable.
          From `sm`: one line per holding, with its value. */}
      <ul className="space-y-3.5">
        {rows.map((r) => (
          <li
            key={r.id}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 text-sm sm:grid-cols-[minmax(14rem,1fr)_minmax(12rem,0.9fr)_3.5rem_7rem] sm:gap-x-4"
          >
            <span className="min-w-0 truncate font-medium text-foreground">{r.name}</span>
            <span
              aria-hidden
              className="order-last col-span-2 h-1.5 overflow-hidden rounded-full bg-muted sm:order-none sm:col-span-1"
            >
              <span
                className="block h-full rounded-full"
                style={{
                  width: `${Math.max(Math.min(r.weight * 100, 100), 1.5)}%`,
                  backgroundColor: r.color,
                }}
              />
            </span>
            <span className="text-right font-semibold text-foreground tabular-nums">
              {formatWeight(r.weight)}
            </span>
            <span className="hidden text-right whitespace-nowrap text-muted-foreground tabular-nums sm:block sensitive-amount">
              {formatCurrency(r.value)}
            </span>
          </li>
        ))}
      </ul>
    </article>
  );
}
