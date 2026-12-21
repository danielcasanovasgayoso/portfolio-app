import { AlertTriangle } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SubPageHeader } from "@/components/layout/PageHeader";
import { SaleSimulator } from "@/components/portfolio/SaleSimulator";
import { getTaxReport, type TaxPosition, type TaxYear } from "@/services/tax-report.service";
import { requireAuth } from "@/lib/auth";
import { getFormatters } from "@/lib/formatters.server";
import { useFormatters } from "@/lib/use-formatters";
import { cn } from "@/lib/utils";

const hasPrice = (p: TaxPosition): p is TaxPosition & { price: number } => p.price !== null;

export default async function TaxPage() {
  const user = await requireAuth();
  const [report, t, { formatCurrency, formatDate }] = await Promise.all([
    getTaxReport(user.id),
    getTranslations("tax"),
    getFormatters(),
  ]);

  const { current, previous, positions, warnings } = report;
  const priced = positions.filter(hasPrice);
  const years = [current, ...previous].filter((y) => y.sales.length > 0 || y.dividends > 0);

  return (
    <div className="min-h-screen pb-nav">
      <SubPageHeader
        title={t("title")}
        backHref="/investments"
        backLabel={t("backToInvestments")}
      />

      <main className="p-4 space-y-4 max-w-5xl mx-auto">
        <div className="grid gap-4 sm:grid-cols-2">
          <SummaryCard
            title={t("realizedIn", { year: String(current.year) })}
            gain={current.netGains}
            tax={current.tax}
            taxLabel={t("estimatedTax")}
          />
          <SummaryCard
            title={t("latent")}
            gain={report.latentGain}
            tax={report.latentTax}
            taxLabel={t("latentTax")}
          />
        </div>

        {warnings.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-500" aria-hidden />
                {t("warningsTitle")}
              </CardTitle>
              <p className="text-xs text-muted-foreground">{t("warningsHint")}</p>
            </CardHeader>
            <CardContent>
              <ul>
                {warnings.map((w) => (
                  <li
                    key={`${w.transactionId}-${w.direction}`}
                    className="flex items-start justify-between gap-4 py-2.5 border-b border-border last:border-0 text-sm"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{w.assetName}</span>
                      <span className="block text-xs text-muted-foreground">
                        {formatDate(w.date)} · {t(w.direction === "IN" ? "noOrigin" : "noDestination")}
                      </span>
                    </span>
                    <span className="shrink-0 font-mono tabular-nums sensitive-amount">
                      {formatCurrency(w.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}

        {priced.length > 0 && (
          <SaleSimulator
            positions={priced}
            base={{
              year: current.year,
              netGains: current.netGains,
              dividends: current.dividends,
            }}
          />
        )}

        {positions.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>{t("positions")}</CardTitle>
              <p className="text-xs text-muted-foreground">{t("positionsHint")}</p>
            </CardHeader>
            <CardContent>
              <ul>
                {positions.map((p) => (
                  <li
                    key={p.assetId}
                    className="flex items-start justify-between gap-4 py-3 border-b border-border last:border-0"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{p.name}</span>
                      <AmountPair
                        first={t("costAmount", { amount: formatCurrency(p.cost) })}
                        second={t("valueAmount", { amount: formatCurrency(p.marketValue) })}
                      />
                    </span>
                    <Gain value={p.gain} className="shrink-0 text-sm" />
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}

        {years.length === 0 ? (
          <Card>
            <CardContent className="p-6">
              <p className="text-sm text-muted-foreground text-center">{t("noSales")}</p>
            </CardContent>
          </Card>
        ) : (
          years.map((y) => <YearCard key={y.year} year={y} />)
        )}

        <p className="px-1 text-xs text-muted-foreground">{t("disclaimer")}</p>
      </main>
    </div>
  );
}

function Gain({ value, className }: { value: number; className?: string }) {
  const { formatCurrency } = useFormatters();
  // Judge the sign on what is shown, so a gain of 0,004 € is not green.
  const cents = Math.round(value * 100);
  return (
    <span
      className={cn(
        "whitespace-nowrap font-mono font-semibold tabular-nums sensitive-amount",
        cents > 0 && "text-gain",
        cents < 0 && "text-loss",
        className
      )}
    >
      {cents > 0 ? "+" : ""}
      {formatCurrency(cents / 100)}
    </span>
  );
}

/** Two labelled amounts that wrap between them, never inside one. */
function AmountPair({ first, second }: { first: string; second: string }) {
  return (
    <span className="flex flex-wrap gap-x-3 text-xs text-muted-foreground sensitive-amount">
      <span className="whitespace-nowrap">{first}</span>
      <span className="whitespace-nowrap">{second}</span>
    </span>
  );
}

function SummaryCard({
  title,
  gain,
  tax,
  taxLabel,
}: {
  title: string;
  gain: number;
  tax: number;
  taxLabel: string;
}) {
  const { formatCurrency } = useFormatters();
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        <Gain value={gain} className="block text-2xl" />
        <p className="flex justify-between gap-4 text-sm text-muted-foreground">
          <span>{taxLabel}</span>
          <span className="shrink-0 whitespace-nowrap font-mono font-semibold tabular-nums sensitive-amount">
            {formatCurrency(tax)}
          </span>
        </p>
      </CardContent>
    </Card>
  );
}

async function YearCard({ year }: { year: TaxYear }) {
  const [t, { formatCurrency, formatDate }] = await Promise.all([
    getTranslations("tax"),
    getFormatters(),
  ]);
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
        <div>
          <CardTitle>{t("yearTitle", { year: String(year.year) })}</CardTitle>
          <p className="text-xs text-muted-foreground sensitive-amount">
            {t("yearTax", { amount: formatCurrency(year.tax) })}
          </p>
        </div>
        <Gain value={year.netGains} className="shrink-0" />
      </CardHeader>
      <CardContent>
        <ul>
          {year.sales.map((s) => (
            <li
              key={s.transactionId}
              className="flex items-start justify-between gap-4 py-3 border-b border-border last:border-0"
            >
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{s.assetName}</span>
                <span className="block text-xs text-muted-foreground">
                  {formatDate(s.date)}
                  {s.incomplete && ` · ${t("incomplete")}`}
                </span>
                <AmountPair
                  first={t("costAmount", { amount: formatCurrency(s.cost) })}
                  second={t("saleAmount", { amount: formatCurrency(s.proceeds) })}
                />
              </span>
              <Gain value={s.gain} className="shrink-0 text-sm" />
            </li>
          ))}
          {year.dividends > 0 && (
            <li className="flex items-center justify-between gap-4 py-3 text-sm">
              <span className="font-medium">{t("dividends")}</span>
              <Gain value={year.dividends} className="shrink-0" />
            </li>
          )}
        </ul>
      </CardContent>
    </Card>
  );
}
