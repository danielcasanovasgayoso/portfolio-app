import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { SubPageHeader, SubPageMain } from "@/components/layout/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DataRow } from "@/components/ui/data-row";
import { requireAuth } from "@/lib/auth";
import { getPropertyDetail } from "@/services/real-estate.service";
import { getFormatters } from "@/lib/formatters.server";
import { AmortizationTable } from "@/components/real-estate/AmortizationTable";
import { ValuationsManager } from "@/components/real-estate/ValuationsManager";
import { AmortizationsManager } from "@/components/real-estate/AmortizationsManager";
import { PropertyActions } from "@/components/real-estate/PropertyActions";
import {
  RealEstateChart,
  type RealEstateChartPoint,
} from "@/components/real-estate/RealEstateChart";
import type { PropertyDetail } from "@/types/real-estate";

interface PageProps {
  params: Promise<{ id: string }>;
}

/**
 * Builds the value-over-time series: mortgage balance plus a linearly interpolated
 * market value between real valuations (flat after the last one). Real valuation
 * dates are flagged so the chart can mark them.
 */
function buildChartData(property: PropertyDetail): RealEstateChartPoint[] {
  const valuations = [...property.valuations].sort((a, b) =>
    a.date.localeCompare(b.date)
  );
  const round2 = (n: number) => Math.round(n * 100) / 100;

  // Linear interpolation between surrounding valuations; null before the first,
  // flat (last value) after the last.
  const interpolateValuation = (date: string): number | null => {
    if (valuations.length === 0) return null;
    if (date < valuations[0].date) return null;
    const last = valuations[valuations.length - 1];
    if (date >= last.date) return last.value;
    for (let i = 0; i < valuations.length - 1; i++) {
      const a = valuations[i];
      const b = valuations[i + 1];
      if (date >= a.date && date <= b.date) {
        const ta = new Date(a.date).getTime();
        const tb = new Date(b.date).getTime();
        const td = new Date(date).getTime();
        const frac = tb === ta ? 0 : (td - ta) / (tb - ta);
        return round2(a.value + (b.value - a.value) * frac);
      }
    }
    return null;
  };

  const valuationDates = new Set(valuations.map((v) => v.date));

  if (property.schedule.length > 0) {
    // Most-recent payment balance on or before the given date.
    const balanceAt = (date: string): number => {
      let bal = property.mortgage!.loanAmount;
      for (const row of property.schedule) {
        if (row.paymentDate <= date) bal = row.balance;
        else break;
      }
      return bal;
    };

    // Merge monthly schedule dates with real valuation dates onto one axis.
    const dates = new Set<string>(property.schedule.map((r) => r.paymentDate));
    for (const v of valuations) dates.add(v.date);
    const sorted = [...dates].sort((a, b) => a.localeCompare(b));

    return sorted.map((date) => {
      const marketValue = interpolateValuation(date);
      const balance = balanceAt(date);
      return {
        date,
        balance,
        marketValue,
        equity: marketValue != null ? round2(marketValue - balance) : null,
        isValuation: valuationDates.has(date),
      };
    });
  }

  // No mortgage: plot the valuations (Recharts joins them linearly).
  return valuations.map((v) => ({
    date: v.date,
    balance: null,
    marketValue: v.value,
    equity: v.value,
    isValuation: true,
  }));
}

function SummaryStat({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardContent className="px-4 sm:px-5">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className="mt-1 text-base font-bold tabular-nums whitespace-nowrap sm:text-lg sensitive-amount">
          {value}
        </dd>
      </CardContent>
    </Card>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <DataRow label={label} strong={strong} sensitive>
      {value}
    </DataRow>
  );
}

export default async function PropertyDetailPage({ params }: PageProps) {
  const { formatCurrency, formatWeight } = await getFormatters();
  const user = await requireAuth();
  const { id } = await params;
  const t = await getTranslations("realEstate");
  const property = await getPropertyDetail(user.id, id);

  if (!property) notFound();

  const { acquisition, mortgageSummary } = property;
  const chartData = buildChartData(property);

  return (
    <div className="min-h-screen pb-nav">
      <SubPageHeader
        title={property.name}
        backHref="/real-estate"
        backLabel={t("back")}
        actions={<PropertyActions propertyId={property.id} />}
      />

      <SubPageMain>
        {/* Summary stats */}
        <dl className="grid gap-3 min-[350px]:grid-cols-2 lg:grid-cols-4">
          <SummaryStat label={t("acquisitionCost")} value={formatCurrency(acquisition.total)} />
          <SummaryStat
            label={t("marketValue")}
            value={property.marketValue != null ? formatCurrency(property.marketValue) : "—"}
          />
          <SummaryStat
            label={t("equity")}
            value={property.equity != null ? formatCurrency(property.equity) : "—"}
          />
          <SummaryStat
            label={t("monthlyPayment")}
            value={
              mortgageSummary ? formatCurrency(mortgageSummary.monthlyPayment) : "—"
            }
          />
        </dl>

        {/* Chart */}
        {chartData.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>{t("valueOverTime")}</CardTitle>
            </CardHeader>
            <CardContent>
              <RealEstateChart
                data={chartData}
                labels={{
                  balance: t("mortgageBalance"),
                  marketValue: t("marketValue"),
                  equity: t("equity"),
                }}
              />
            </CardContent>
          </Card>
        )}

        <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
          {/* Acquisition cost */}
          <Card>
            <CardHeader>
              <CardTitle>{t("acquisitionCost")}</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="-my-2.5">
                <Row label={`${t("purchasePrice")} (${t("excludingTaxes")})`} value={formatCurrency(acquisition.purchasePrice)} />
                <Row label={`${t("vat")} (${formatWeight(property.vatRate)})`} value={formatCurrency(acquisition.vat)} />
                <Row label={`${t("transferTax")} (${formatWeight(property.transferTaxRate)})`} value={formatCurrency(acquisition.transferTax)} />
                <Row label={t("purchaseCosts")} value={formatCurrency(acquisition.purchaseCosts)} />
                <Row label={t("acquisitionCost")} value={formatCurrency(acquisition.total)} strong />
              </dl>
            </CardContent>
          </Card>

          {/* Mortgage summary */}
          {mortgageSummary && (
            <Card>
              <CardHeader>
                <CardTitle>{t("mortgageSummary")}</CardTitle>
              </CardHeader>
              <CardContent>
                <dl className="-my-2.5">
                  <Row label={t("loanAmount")} value={formatCurrency(property.mortgage!.loanAmount)} />
                  <Row label={t("downPayment")} value={formatCurrency(mortgageSummary.downPayment)} />
                  <Row label={t("monthlyPayment")} value={formatCurrency(mortgageSummary.monthlyPayment)} />
                  <Row label={t("remainingBalance")} value={formatCurrency(mortgageSummary.remainingBalance)} strong />
                  <Row label={t("pendingQuotas")} value={String(mortgageSummary.pendingQuotas)} />
                  <Row label={t("remainingYears")} value={String(mortgageSummary.remainingYears)} />
                  <Row label={t("totalInterest")} value={formatCurrency(mortgageSummary.totalInterest)} />
                  <Row label={t("paidToDate")} value={formatCurrency(mortgageSummary.paidToDate)} />
                </dl>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Owner splits */}
        {property.ownerSplits.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>{t("ownerSplit")}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-x-8 gap-y-5 md:grid-cols-2">
              {property.ownerSplits.map((o) => (
                <div key={o.ownerId}>
                  <p className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-semibold">{o.name}</span>
                    <span className="text-muted-foreground tabular-nums">
                      {formatWeight(o.sharePct / 100)}
                    </span>
                  </p>
                  <dl>
                    <Row label={t("downPayment")} value={formatCurrency(o.downPayment)} />
                    <Row label={t("paidToDate")} value={formatCurrency(o.paidToDate)} />
                    <Row label={t("invested")} value={formatCurrency(o.invested)} />
                    <Row label={t("remainingBalance")} value={formatCurrency(o.remainingBalance)} />
                  </dl>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Valuations */}
        <Card>
          <CardHeader>
            <CardTitle>{t("valuations")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ValuationsManager propertyId={property.id} valuations={property.valuations} />
          </CardContent>
        </Card>

        {/* Partial amortizations + schedule */}
        {mortgageSummary && (
          <>
            <Card>
              <CardHeader>
                <CardTitle>{t("amortizations")}</CardTitle>
              </CardHeader>
              <CardContent>
                <AmortizationsManager
                  propertyId={property.id}
                  amortizations={property.mortgage!.partialAmortizations}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t("amortizationSchedule")}</CardTitle>
              </CardHeader>
              <CardContent>
                <AmortizationTable schedule={property.schedule} />
              </CardContent>
            </Card>
          </>
        )}
      </SubPageMain>
    </div>
  );
}
