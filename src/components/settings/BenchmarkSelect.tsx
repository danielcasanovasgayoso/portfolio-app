"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { updateBenchmark } from "@/actions/settings";

/** Select value standing for "no asset chosen": the default index. */
const DEFAULT_VALUE = "__default__";

interface BenchmarkSelectProps {
  /** ISIN of the chosen asset, or null for the default index. */
  currentIsin: string | null;
  /** Display name of the default index. */
  defaultName: string;
  /** The user's priced assets that can be chosen. */
  options: { isin: string; name: string }[];
}

/** Picks what the investments performance chart is compared with. */
export function BenchmarkSelect({ currentIsin, defaultName, options }: BenchmarkSelectProps) {
  const t = useTranslations("settings");
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  // A chosen asset that no longer exists falls back to the default.
  const initial =
    currentIsin && options.some((o) => o.isin === currentIsin) ? currentIsin : DEFAULT_VALUE;
  const [value, setValue] = useState(initial);

  const labelFor = (v: string) =>
    v === DEFAULT_VALUE ? defaultName : options.find((o) => o.isin === v)?.name ?? defaultName;

  const handleChange = (next: unknown) => {
    const nextValue = String(next);
    if (nextValue === value) return;
    const previous = value;
    setValue(nextValue);
    startTransition(async () => {
      const result = await updateBenchmark(nextValue === DEFAULT_VALUE ? null : nextValue);
      if (result.success) {
        router.refresh();
      } else {
        setValue(previous);
      }
    });
  };

  return (
    <Select value={value} onValueChange={handleChange} disabled={isPending}>
      <SelectTrigger aria-label={t("benchmark")} className="w-full min-w-0">
        <SelectValue className="min-w-0">
          <span className="truncate">{labelFor(value)}</span>
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {/* Fund names are long: wrap them so similar ones stay distinguishable. */}
        <SelectItem value={DEFAULT_VALUE} className="py-1.5">
          <span className="whitespace-normal">{defaultName}</span>
        </SelectItem>
        {options.map((o) => (
          <SelectItem key={o.isin} value={o.isin} className="py-1.5">
            <span className="whitespace-normal">{o.name}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
