import { GoodsTabs } from "@/components/layout/GoodsTabs";
import { Suspense } from "react";
import Link from "next/link";
import { ChevronRight, Plus, Home } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/PageHeader";
import { PriceChart } from "@/components/charts";
import {
  getProperties,
  getRealEstateSummary,
  getRealEstateEquityHistory,
} from "@/services/real-estate.service";
import { requireAuth } from "@/lib/auth";
import { getFormatters } from "@/lib/formatters.server";
import { RealEstateSkeleton } from "@/components/skeletons";
import { gainTextClass } from "@/lib/formatters";
import { cn } from "@/lib/utils";

const addButtonClass =
  "inline-flex shrink-0 items-center justify-center rounded-xl text-sm font-medium transition-colors bg-primary text-primary-foreground hover:bg-primary/90 h-11 px-5 py-2";

export default async function RealEstatePage() {
  const user = await requireAuth();
  const t = await getTranslations("realEstate");
  const nav = await getTranslations("nav");

  return (
    <div className="min-h-screen bg-background">
      <main className="pb-nav max-w-5xl mx-auto">
        <PageHeader
          title={nav("goods")}
          actions={
            <Link
              href="/real-estate/new"
              aria-label={t("addProperty")}
              className="inline-flex items-center justify-center h-10 w-10 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 transition-colors active:scale-95"
            >
              <Plus className="h-5 w-5" />
            </Link>
          }
        />

        <GoodsTabs />
        <Suspense fallback={<RealEstateSkeleton />}>
          <RealEstateContent userId={user.id} />
        </Suspense>
      </main>
    </div>
  );
}

async function RealEstateContent({ userId }: { userId: string }) {
  const { formatCurrency, formatPercent } = await getFormatters();
  const [properties, summary, history] = await Promise.all([
    getProperties(userId),
    getRealEstateSummary(userId),
    getRealEstateEquityHistory(userId),
  ]);
  const t = await getTranslations("realEstate");
  const tDashboard = await getTranslations("dashboard");

  if (properties.length === 0) {
    return <RealEstateEmptyState />;
  }

  return (
    <>
      {/* Equity hero — aggregate figures so the screen reads as a portfolio,
          not a lone card, even with a single property. */}
      <div className="px-4 md:px-8 mb-6">
        <article className="dark bg-hero-gradient rounded-xl shadow-ambient p-5 sm:p-8">
          <span className="label-sm block mb-3">{t("equity")}</span>
          <p className="text-3xl min-[360px]:text-4xl sm:text-5xl md:text-6xl whitespace-nowrap font-bold tracking-tight text-foreground sensitive-amount mb-2">
            {formatCurrency(summary.userEquity)}
          </p>
          <p
            className={cn(
              "mb-5 flex flex-wrap gap-x-2 text-sm font-semibold tabular-nums",
              gainTextClass(summary.userGain)
            )}
          >
            <span className="sensitive-amount">
              {summary.userGain > 0 ? "+" : ""}
              {formatCurrency(summary.userGain)}
            </span>
            <span>{formatPercent(summary.userGainPercent)}</span>
          </p>

          <div className="grid grid-cols-2 divide-x divide-border">
            <div className="min-w-0 space-y-1.5 pr-3 sm:pr-4">
              <span className="label-sm block">
                {t("marketValue")}
              </span>
              <p className="text-sm font-semibold tabular-nums text-foreground sensitive-amount">
                {formatCurrency(summary.marketValue)}
              </p>
            </div>
            <div className="min-w-0 space-y-1.5 pl-3 sm:pl-4">
              <span className="label-sm block">
                {t("mortgageBalance")}
              </span>
              <p className="text-sm font-semibold tabular-nums text-foreground sensitive-amount">
                {formatCurrency(summary.mortgageBalance)}
              </p>
            </div>
          </div>
        </article>
      </div>

      {/* Equity evolution — only meaningful with more than one data point. */}
      {history.length > 1 && (
        <div className="px-4 md:px-8 mb-6">
          <article className="bg-card rounded-xl shadow-ambient p-5 sm:p-8">
            <span className="label-sm block mb-4">{t("valueOverTime")}</span>
            <PriceChart data={history} showTimeframes />
          </article>
        </div>
      )}

      {/* Properties */}
      <section className="mt-8 px-4 md:px-8">
        <header className="px-1 pb-3">
          <h2 className="text-lg font-bold text-foreground tracking-tight">
            {t("properties")}
          </h2>
          <p className="text-xs text-muted-foreground">
            {tDashboard("realEstateDescription", { count: summary.propertiesCount })}
          </p>
        </header>
        <div className="grid gap-4 sm:grid-cols-2">
          {properties.map((p) => (
            <Link key={p.id} href={`/real-estate/${p.id}`}>
              <Card className="transition-transform active:scale-[0.99]">
                <CardContent className="px-5 space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="flex items-center justify-center h-10 w-10 shrink-0 rounded-md bg-primary/10 text-primary-text">
                      <Home className="h-5 w-5" aria-hidden />
                    </div>
                    <span className="min-w-0 flex-1 text-[15px] font-semibold truncate">{p.name}</span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <p className="text-xs text-muted-foreground">{t("marketValue")}</p>
                      <p className="font-semibold tabular-nums sensitive-amount">
                        {p.marketValue != null ? formatCurrency(p.marketValue) : "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">{t("mortgageBalance")}</p>
                      <p className="font-semibold tabular-nums sensitive-amount">
                        {p.mortgageBalance != null
                          ? formatCurrency(p.mortgageBalance)
                          : "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">{t("equity")}</p>
                      <p className="font-semibold tabular-nums sensitive-amount">
                        {p.equity != null ? formatCurrency(p.equity) : "—"}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">{t("acquisitionCost")}</p>
                      <p className="font-semibold tabular-nums sensitive-amount">
                        {formatCurrency(p.acquisitionTotal)}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}

async function RealEstateEmptyState() {
  const t = await getTranslations("realEstate");

  return (
    <div className="flex flex-col items-center justify-center py-20 text-center px-4">
      <div className="flex items-center justify-center h-14 w-14 rounded-lg bg-primary/10 text-primary-text mb-4">
        <Home className="h-7 w-7" />
      </div>
      <p className="text-lg font-medium">{t("emptyTitle")}</p>
      <p className="text-sm text-muted-foreground mb-6">{t("emptyDescription")}</p>
      <Link href="/real-estate/new" className={addButtonClass}>
        <Plus className="mr-2 h-4 w-4" />
        {t("addProperty")}
      </Link>
    </div>
  );
}
