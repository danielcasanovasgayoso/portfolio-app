"use client";

import { useTranslations } from "next-intl";
import { useFormatters } from "@/lib/use-formatters";
import { cn } from "@/lib/utils";
import {
  ArrowDownCircle,
  ArrowUpCircle,
  ArrowRightLeft,
  Coins,
  Receipt,
} from "lucide-react";

interface Transaction {
  id: string;
  type: string;
  date: string;
  shares: number;
  pricePerShare: number | null;
  totalAmount: number;
  fees: number;
}

interface TransactionTimelineProps {
  transactions: Transaction[];
  currentPrice?: number | null;
}

function getTransactionIcon(type: string) {
  switch (type) {
    case "BUY":
      return <ArrowDownCircle className="h-5 w-5 text-green-500" />;
    case "SELL":
      return <ArrowUpCircle className="h-5 w-5 text-red-500" />;
    case "TRANSFER_IN":
      return <ArrowRightLeft className="h-5 w-5 text-green-500" />;
    case "TRANSFER_OUT":
      return <ArrowRightLeft className="h-5 w-5 text-orange-500" />;
    case "DIVIDEND":
      return <Coins className="h-5 w-5 text-amber-500" />;
    case "FEE":
      return <Receipt className="h-5 w-5 text-gray-500" />;
    default:
      return <ArrowRightLeft className="h-5 w-5 text-gray-400" />;
  }
}

function getTransactionColor(type: string) {
  switch (type) {
    case "BUY":
      return "text-green-600 dark:text-green-400";
    case "SELL":
      return "text-red-600 dark:text-red-400";
    case "TRANSFER_IN":
      return "text-green-600 dark:text-green-400";
    case "TRANSFER_OUT":
      return "text-orange-600 dark:text-orange-400";
    case "DIVIDEND":
      return "text-amber-600 dark:text-amber-400";
    default:
      return "text-muted-foreground";
  }
}

export function TransactionTimeline({
  transactions,
  currentPrice,
}: TransactionTimelineProps) {
  const { formatCurrency, formatPercent, formatShares, formatDate } = useFormatters();
  const t = useTranslations("assetDetail");

  if (transactions.length === 0) {
    return (
      <p className="text-sm text-muted-foreground text-center py-4">
        {t("noTransactions")}
      </p>
    );
  }

  const getTransactionLabel = (type: string) => {
    if (type === "TRANSFER_IN") return t("transferIn");
    if (type === "TRANSFER_OUT") return t("transferOut");
    return type.charAt(0) + type.slice(1).toLowerCase();
  };

  return (
    <div className="space-y-4">
      {transactions.map((txn, index) => (
        <div
          key={txn.id}
          className={cn(
            "flex items-start gap-3 pb-4",
            index < transactions.length - 1 && "border-b border-border"
          )}
        >
          <div className="mt-0.5">{getTransactionIcon(txn.type)}</div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between">
              <span
                className={cn(
                  "text-sm font-medium",
                  getTransactionColor(txn.type)
                )}
              >
                {getTransactionLabel(txn.type)}
              </span>
              <span className="text-sm text-muted-foreground">
                {formatDate(txn.date)}
              </span>
            </div>
            <div className="mt-1 text-sm text-muted-foreground">
              {txn.type !== "DIVIDEND" && txn.type !== "FEE" && (
                <span>
                  <span className="sensitive-amount">
                    {formatShares(txn.shares)}
                  </span>{" "}
                  {t("shares").toLowerCase()}
                  {txn.pricePerShare && (
                    <>
                      {" @ "}
                      <span className="sensitive-amount">
                        {formatCurrency(txn.pricePerShare)}
                      </span>
                    </>
                  )}
                </span>
              )}
            </div>
            <div className="mt-1 flex items-center justify-between">
              <span className="text-sm font-semibold sensitive-amount">
                {txn.type === "BUY" || txn.type === "TRANSFER_IN"
                  ? "-"
                  : txn.type === "SELL" || txn.type === "DIVIDEND"
                    ? "+"
                    : ""}
                {formatCurrency(txn.totalAmount)}
              </span>
              {txn.fees > 0 && (
                <span className="text-xs text-muted-foreground">
                  {t.rich("fees", {
                    amount: formatCurrency(txn.fees),
                    val: (chunks) => (
                      <span className="sensitive-amount">{chunks}</span>
                    ),
                  })}
                </span>
              )}
            </div>
            {currentPrice != null &&
              txn.pricePerShare != null &&
              (txn.type === "BUY" || txn.type === "TRANSFER_IN") && (() => {
                const gainLoss = (currentPrice - txn.pricePerShare) * txn.shares;
                const gainLossPercent = (currentPrice - txn.pricePerShare) / txn.pricePerShare;
                const isPositive = gainLoss >= 0;
                return (
                  <div className="mt-1 flex items-center gap-2">
                    <span
                      className={cn(
                        "text-xs font-medium",
                        isPositive
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-red-600 dark:text-red-400"
                      )}
                    >
                      {t("unrealized")}:{" "}
                      <span className="sensitive-amount">
                        {isPositive ? "+" : ""}
                        {formatCurrency(gainLoss)}
                      </span>{" "}
                      ({formatPercent(gainLossPercent)})
                    </span>
                  </div>
                );
              })()}
          </div>
        </div>
      ))}
    </div>
  );
}
