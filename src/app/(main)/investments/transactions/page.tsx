import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { SubPageHeader, SubPageMain } from "@/components/layout/PageHeader";
import { TransactionsSkeleton } from "@/components/skeletons";
import { getTransactions, getAssets } from "@/actions/transactions";
import { TransactionsContent } from "./TransactionsContent";
import { requireAuth } from "@/lib/auth";

interface TransactionsPageProps {
  searchParams: Promise<{
    types?: string;
    assetId?: string;
    dateFrom?: string;
    dateTo?: string;
    page?: string;
    perPage?: string;
  }>;
}

export default async function TransactionsPage({
  searchParams,
}: TransactionsPageProps) {
  await requireAuth();
  const t = await getTranslations("transactions");

  return (
    <div className="min-h-screen pb-nav">
      <SubPageHeader
        title={t("title")}
        backHref="/investments"
        backLabel={t("backToInvestments")}
      />

      <SubPageMain>
        <Suspense fallback={<TransactionsSkeleton />}>
          <TransactionsLoader searchParams={searchParams} />
        </Suspense>
      </SubPageMain>
    </div>
  );
}

async function TransactionsLoader({
  searchParams,
}: {
  searchParams: Promise<{
    types?: string;
    assetId?: string;
    dateFrom?: string;
    dateTo?: string;
    page?: string;
    perPage?: string;
  }>;
}) {
  const params = await searchParams;

  const filters = {
    types: params.types?.split(",").filter(Boolean) as
      | ("BUY" | "SELL" | "TRANSFER_IN" | "TRANSFER_OUT" | "DIVIDEND" | "FEE")[]
      | undefined,
    assetId: params.assetId,
    dateFrom: params.dateFrom ? new Date(params.dateFrom) : undefined,
    dateTo: params.dateTo ? new Date(params.dateTo) : undefined,
    page: params.page ? parseInt(params.page) : 1,
    perPage: params.perPage ? parseInt(params.perPage) : 20,
  };

  const [transactionsResult, assets] = await Promise.all([
    getTransactions(filters),
    getAssets(),
  ]);

  return (
    <TransactionsContent
      transactions={transactionsResult}
      assets={assets}
    />
  );
}
