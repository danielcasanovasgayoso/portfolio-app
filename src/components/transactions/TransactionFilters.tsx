"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { format, parseISO } from "date-fns";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TRANSACTION_TYPES, useTransactionTypeLabel } from "./transaction-type";
import type { Asset } from "@prisma/client";
import type { TransactionType } from "@/types/transaction";

const FILTER_PARAMS = ["types", "assetId", "dateFrom", "dateTo"] as const;
type FilterParam = (typeof FILTER_PARAMS)[number];

/** Whether the URL narrows the transaction list. */
export function hasTransactionFilters(params: { get(name: string): string | null }) {
  return FILTER_PARAMS.some((name) => !!params.get(name));
}

interface TransactionFiltersProps {
  assets: Pick<Asset, "id" | "name" | "isin" | "ticker" | "category">[];
  /** Number of transactions that match the filters. */
  total: number;
}

/** Filters kept in the URL: each control shows its own state. */
export function TransactionFilters({ assets, total }: TransactionFiltersProps) {
  const t = useTranslations("transactions");
  const typeLabel = useTransactionTypeLabel();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const types = searchParams.get("types")?.split(",").filter(Boolean) ?? [];
  const assetId = searchParams.get("assetId") ?? "";
  const selectedAsset = assets.find((a) => a.id === assetId);

  const setFilter = (name: FilterParam, value: string | undefined) => {
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set(name, value);
    else params.delete(name);
    // The filtered list starts again on its first page.
    params.delete("page");
    const query = params.toString();
    router.push(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  const toggleType = (type: TransactionType) => {
    const next = types.includes(type) ? types.filter((x) => x !== type) : [...types, type];
    setFilter("types", next.join(","));
  };

  const dateFilter = (name: "dateFrom" | "dateTo", label: string) => {
    const value = searchParams.get(name);
    return (
      <DatePicker
        value={value ? parseISO(value) : undefined}
        onChange={(date) => setFilter(name, date && format(date, "yyyy-MM-dd"))}
        placeholder={label}
        aria-label={label}
        clearable
      />
    );
  };

  return (
    <div className="space-y-3">
      {/* One line that scrolls sideways on phones, up to the screen edges */}
      <div
        role="group"
        aria-label={t("type")}
        className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-0.5 md:mx-0 md:flex-wrap md:px-0"
      >
        {TRANSACTION_TYPES.map((type) => {
          const selected = types.includes(type);
          return (
            <button
              key={type}
              type="button"
              aria-pressed={selected}
              onClick={() => toggleType(type)}
              className={cn(
                "h-9 shrink-0 rounded-full border px-3.5 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                selected
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-input bg-card text-foreground hover:bg-muted"
              )}
            >
              {typeLabel(type)}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-2 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <Select
          value={assetId}
          onValueChange={(value: unknown) => setFilter("assetId", (value as string) || undefined)}
        >
          <SelectTrigger aria-label={t("asset")} className="col-span-2 w-full md:col-span-1">
            <SelectValue>{selectedAsset?.name ?? t("allAssets")}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="">{t("allAssets")}</SelectItem>
            {assets.map((asset) => (
              <SelectItem key={asset.id} value={asset.id}>
                {asset.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {dateFilter("dateFrom", t("fromDate"))}
        {dateFilter("dateTo", t("toDate"))}
      </div>

      <div className="flex h-9 items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {t("count", { count: total })}
        </p>
        {hasTransactionFilters(searchParams) && (
          <Button
            variant="tertiary"
            size="sm"
            className="-mr-3"
            onClick={() => router.push(pathname, { scroll: false })}
          >
            {t("clearFilters")}
          </Button>
        )}
      </div>
    </div>
  );
}
