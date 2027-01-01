import { Suspense } from "react";
import Link from "next/link";
import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import {
  Car,
  Wallet,
  TrendingUp,
  Home,
  ChevronRight,
  LayoutDashboard,
  type LucideIcon,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { NetWorthHero } from "@/components/dashboard/NetWorthHero";
import { getDashboardData } from "@/services/dashboard.service";
import { requireAuth } from "@/lib/auth";
import {
  NET_WORTH_DOMAINS_COOKIE,
  parseNetWorthDomains,
} from "@/lib/net-worth-filter";
import { useFormatters } from "@/lib/use-formatters";
import { gainTextClass } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import { DashboardSkeleton } from "@/components/skeletons";

// Domain colors, resolved from the theme so the hero can use lighter steps.
const DOMAIN_COLORS = {
  wallet: "var(--series-wallet)",
  investments: "var(--series-investments)",
  personal: "var(--series-personal)",
  realEstate: "var(--series-real-estate)",
} as const;

export default async function DashboardPage() {
  const user = await requireAuth();
  const t = await getTranslations("dashboard");

  return (
    <div className="min-h-screen bg-background">
      <main className="pb-nav max-w-5xl mx-auto">
        <PageHeader title={t("title")} />

        <Suspense fallback={<DashboardSkeleton />}>
          <DashboardContent userId={user.id} />
        </Suspense>
      </main>
    </div>
  );
}

async function DashboardContent({ userId }: { userId: string }) {
  const [data, t, cookieStore] = await Promise.all([
    getDashboardData(userId),
    getTranslations("dashboard"),
    cookies(),
  ]);

  if (data.isEmpty) {
    return <DashboardEmptyState />;
  }

  const domains: DomainRowProps[] = [
    {
      href: "/wallet",
      icon: Wallet,
      color: DOMAIN_COLORS.wallet,
      title: t("wallet"),
      value: data.wallet.balance,
      description: t("walletDescription"),
    },
    {
      href: "/investments",
      icon: TrendingUp,
      color: DOMAIN_COLORS.investments,
      title: t("investments"),
      value: data.investments.marketValue,
      description: t("investmentsDescription", {
        count: data.investments.holdingsCount,
      }),
      gainLoss: data.investments.gainLoss,
      gainLossPercent: data.investments.gainLossPercent,
    },
    {
      href: "/real-estate",
      icon: Home,
      color: DOMAIN_COLORS.realEstate,
      title: t("realEstate"),
      value: data.realEstate.userEquity,
      description: t("realEstateDescription", {
        count: data.realEstate.propertiesCount,
      }),
      gainLoss: data.realEstate.userGain,
      gainLossPercent: data.realEstate.userGainPercent,
    },
    {
      href: "/personal",
      icon: Car,
      color: DOMAIN_COLORS.personal,
      title: t("personal"),
      value: data.personal.net,
      description: t("personalDescription"),
    },
  ];
  // A domain in debt has no share of the total, so it is left out of the bar.
  const positiveTotal = domains.reduce((sum, d) => sum + Math.max(d.value, 0), 0);

  return (
    <>
      {/* Net worth hero with combined evolution, filterable by domain */}
      <div className="px-4 md:px-8 mb-6">
        <NetWorthHero
          initialEnabled={parseNetWorthDomains(
            cookieStore.get(NET_WORTH_DOMAINS_COOKIE)?.value
          )}
          domains={[
            {
              id: "wallet",
              label: t("wallet"),
              color: DOMAIN_COLORS.wallet,
              value: data.wallet.balance,
              history: data.histories.wallet,
            },
            {
              id: "investments",
              label: t("investments"),
              color: DOMAIN_COLORS.investments,
              value: data.investments.marketValue,
              history: data.histories.investments,
            },
            {
              id: "realEstate",
              label: t("realEstate"),
              color: DOMAIN_COLORS.realEstate,
              value: data.realEstate.userEquity,
              history: data.histories.realEstate,
            },
            {
              id: "personal",
              label: t("personal"),
              color: DOMAIN_COLORS.personal,
              value: data.personal.net,
              history: data.histories.personal,
            },
          ]}
        />
      </div>

      {/* One row per domain with its weight — the only cross-domain surface, read-only */}
      <section className="px-4 md:px-8" aria-label={t("allocation")}>
        <div className="overflow-hidden rounded-xl bg-card shadow-ambient">
          {positiveTotal > 0 && (
            <div className="flex h-2 gap-0.5 mx-4 mt-5 mb-2 sm:mx-6" aria-hidden>
              {domains
                .filter((d) => d.value > 0)
                .map((d) => (
                  <span
                    key={d.href}
                    className="min-w-1 first:rounded-l-full last:rounded-r-full"
                    style={{ flexGrow: d.value, flexBasis: 0, backgroundColor: d.color }}
                  />
                ))}
            </div>
          )}
          <ul className="divide-y divide-border">
            {domains.map((d) => (
              <li key={d.href}>
                <DomainRow
                  {...d}
                  weight={positiveTotal > 0 ? Math.max(d.value, 0) / positiveTotal : null}
                />
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}

interface DomainRowProps {
  href: string;
  icon: LucideIcon;
  color: string;
  title: string;
  value: number;
  description: string;
  gainLoss?: number;
  gainLossPercent?: number;
}

function DomainRow({
  href,
  icon: Icon,
  color,
  title,
  value,
  description,
  gainLoss,
  gainLossPercent,
  weight,
}: DomainRowProps & { weight: number | null }) {
  const { formatCurrency, formatPercent, formatWeight } = useFormatters();

  return (
    <Link
      href={href}
      className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-muted sm:px-6"
    >
      <span
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md"
        style={{
          backgroundColor: `color-mix(in srgb, ${color} 14%, transparent)`,
          color,
        }}
      >
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold">{title}</span>
        <span className="mt-0.5 block text-xs text-muted-foreground">
          {weight !== null && `${formatWeight(weight)} · `}
          {description}
        </span>
      </span>
      <span className="shrink-0 text-right tabular-nums">
        <span className="block text-[15px] font-semibold sensitive-amount">
          {formatCurrency(value)}
        </span>
        {gainLoss !== undefined && gainLossPercent !== undefined && gainLoss !== 0 && (
          <span className={cn("block text-xs font-medium", gainTextClass(gainLoss))}>
            {formatPercent(gainLossPercent)}
          </span>
        )}
      </span>
      <ChevronRight className="hidden h-4 w-4 shrink-0 text-muted-foreground sm:block" aria-hidden />
    </Link>
  );
}

async function DashboardEmptyState() {
  const t = await getTranslations("dashboard");

  const links = [
    { href: "/personal/new", label: t("goToPersonal"), icon: <Car className="w-4 h-4" /> },
    { href: "/wallet", label: t("goToWallet"), icon: <Wallet className="w-4 h-4" /> },
    { href: "/investments", label: t("goToInvestments"), icon: <TrendingUp className="w-4 h-4" /> },
    { href: "/real-estate", label: t("goToRealEstate"), icon: <Home className="w-4 h-4" /> },
  ];

  return (
    <div className="px-4 md:px-8">
      <div className="relative overflow-hidden rounded-xl border border-border/50 bg-card p-8 sm:p-12 text-center">
        <div className="relative z-10 flex flex-col items-center">
          <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mb-8">
            <LayoutDashboard className="w-8 h-8 text-primary" />
          </div>
          <h2 className="text-xl sm:text-2xl font-semibold tracking-tight mb-2">
            {t("emptyTitle")}
          </h2>
          <p className="text-muted-foreground text-sm sm:text-base max-w-sm mb-8">
            {t("emptyDescription")}
          </p>
          <div className="flex flex-col sm:flex-row flex-wrap justify-center gap-3">
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-border bg-card px-4 py-2.5 text-sm font-medium hover:bg-muted/50 transition-colors"
              >
                {l.icon}
                {l.label}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
