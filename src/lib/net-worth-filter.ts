// Which domains count towards the dashboard's "Total net worth" figure and
// chart. The selection is a per-device preference stored in a cookie so the
// server renders the filtered total directly (no flash of the full amount).

import { mergeSeries, type SeriesPoint } from "@/lib/series";

export const NET_WORTH_DOMAINS = ["wallet", "investments", "realEstate", "personal"] as const;

export type NetWorthDomain = (typeof NET_WORTH_DOMAINS)[number];

export const NET_WORTH_DOMAINS_COOKIE = "net-worth-domains";

// v2 stores opt-outs so an unseen domain is included automatically.
// Legacy cookies only listed enabled ids. They cannot distinguish an old
// three-domain install from an explicit opt-out of Other after its launch.
const EXCLUSIONS = "v2:";
const ORIGINAL_DOMAINS = new Set<NetWorthDomain>(["wallet", "investments", "realEstate"]);

export function parseNetWorthDomains(value: string | undefined): NetWorthDomain[] {
  if (!value) return [...NET_WORTH_DOMAINS];
  const exclusions = value.startsWith(EXCLUSIONS);
  const ids = new Set((exclusions ? value.slice(EXCLUSIONS.length) : value).split(","));
  if (!NET_WORTH_DOMAINS.some((id) => ids.has(id))) return [...NET_WORTH_DOMAINS];
  const enabled = NET_WORTH_DOMAINS.filter((id) =>
    exclusions ? !ids.has(id) : ids.has(id) || !ORIGINAL_DOMAINS.has(id)
  );
  return enabled.length ? enabled : [...NET_WORTH_DOMAINS];
}

export function serializeNetWorthDomains(domains: readonly NetWorthDomain[]): string {
  return EXCLUSIONS + NET_WORTH_DOMAINS.filter((d) => !domains.includes(d)).join(",");
}

/** Change only the selected chip, retaining preferences for empty domains. */
export function toggleNetWorthDomain(
  selected: NetWorthDomain[],
  enabled: NetWorthDomain[],
  id: NetWorthDomain
): NetWorthDomain[] {
  if (enabled.length === 1 && enabled.includes(id)) return selected;
  // Include the effective selection when the stored selection was entirely empty.
  const current = new Set([...selected, ...enabled]);
  if (current.has(id)) current.delete(id);
  else current.add(id);
  return NET_WORTH_DOMAINS.filter((d) => current.has(d));
}

/** Sum of the enabled domains' current values, rounded to cents. */
export function sumNetWorth(
  values: Record<NetWorthDomain, number>,
  enabled: readonly NetWorthDomain[]
): number {
  const total = enabled.reduce((sum, d) => sum + values[d], 0);
  return Math.round(total * 100) / 100;
}

/** Combined evolution series of the enabled domains. */
export function mergeNetWorthHistory(
  histories: Record<NetWorthDomain, SeriesPoint[]>,
  enabled: readonly NetWorthDomain[]
): SeriesPoint[] {
  return mergeSeries(...enabled.map((d) => histories[d]));
}
