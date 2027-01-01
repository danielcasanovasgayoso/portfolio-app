// Cross-domain, read-only tools: net worth and settings.

import { z } from "zod";
import { getDashboardData } from "@/services/dashboard.service";
import { getSettings } from "@/services/settings.service";
import {
  NET_WORTH_DOMAINS,
  mergeNetWorthHistory,
  sumNetWorth,
} from "@/lib/net-worth-filter";
import { defineTool, granularitySchema, sampleSeries, type ToolContext } from "../define-tool";

export function registerOverviewTools(ctx: ToolContext) {
  defineTool(
    ctx,
    "get_net_worth",
    {
      title: "Net worth",
      description:
        "Total net worth and its breakdown by domain: wallet cash, investments " +
        "(market value and unrealized gain) and real estate (the user's share of " +
        "equity, net of mortgage), personal assets less linked and standalone loans. Optionally includes the evolution over time.",
      inputSchema: z.object({
        domains: z
          .array(z.enum(NET_WORTH_DOMAINS))
          .min(1)
          .optional()
          .describe("Domains folded into the total. Default: all four."),
        excludeVehicles: z.boolean().default(false).describe(
          "Exclude cars and motorcycles with their linked loans. Keep other goods and standalone debts."
        ),
        history: z
          .enum(["none", "daily", "weekly", "monthly"])
          .default("none")
          .describe("Include the net worth evolution, sampled at this granularity."),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ domains, history, excludeVehicles }) => {
      const data = await getDashboardData(ctx.user.id, excludeVehicles);
      const enabled = [...new Set(domains ?? NET_WORTH_DOMAINS)];
      const netWorth = sumNetWorth(
        {
          wallet: data.wallet.balance,
          investments: data.investments.marketValue,
          realEstate: data.realEstate.userEquity,
          personal: data.personal.net,
        },
        enabled
      );

      return {
        currency: "EUR",
        netWorth,
        domainsIncluded: enabled,
        excludeVehicles,
        wallet: data.wallet,
        investments: data.investments,
        realEstate: data.realEstate,
        personal: data.personal,
        ...(history !== "none" && {
          history: sampleSeries(
            mergeNetWorthHistory(data.histories, enabled),
            granularitySchema.parse(history)
          ).map((p) => ({ date: p.date, value: p.close })),
        }),
      };
    }
  );

  defineTool(
    ctx,
    "get_settings",
    {
      title: "Settings",
      description:
        "The user's app settings: currency, locale, benchmark for performance " +
        "comparison, price updates and whether Gmail import is connected.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
    },
    async () => {
      const s = await getSettings(ctx.user.id);
      return {
        defaultCurrency: s.defaultCurrency,
        locale: s.locale,
        benchmarkIsin: s.benchmarkIsin,
        priceUpdateEnabled: s.priceUpdateEnabled,
        priceCacheDurationMin: s.priceCacheDurationMin,
        hasPriceApiKey: !!s.eodhdApiKey,
        gmailConnected: s.gmailConnected,
        lastGmailImport: s.lastGmailImport?.toISOString() ?? null,
      };
    }
  );
}
