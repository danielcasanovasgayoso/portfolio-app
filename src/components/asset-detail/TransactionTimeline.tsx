"use client";

import { useTranslations } from "next-intl";
import { useFormatters } from "@/lib/use-formatters";
import { gainTextClass } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import { TransactionTypeTag } from "@/components/transactions/transaction-type";
import type { TransactionType } from "@/types/transaction";

interface Transaction {
  id: string;
  type: TransactionType;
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

/** Sign of the cash each operation moves; none when it is only a cost. */
const CASH_SIGN: Partial<Record<TransactionType, string>> = {
  BUY: "−",
  TRANSFER_IN: "−",
  SELL: "+",
  DIVIDEND: "+",
};

export function TransactionTimeline({
  transactions,
  currentPrice,
}: TransactionTimelineProps) {
  const { formatCurrency, formatPercent, formatShares, formatDate } = useFormatters();
  const t = useTranslations("assetDetail");
  const tTx = useTranslations("transactions");

  return (
    <ul className="-my-3 divide-y divide-border">
      {transactions.map((txn) => {
        const isEntry = txn.type === "BUY" || txn.type === "TRANSFER_IN";
        const gain =
          isEntry && currentPrice != null && txn.pricePerShare
            ? {
                amount: (currentPrice - txn.pricePerShare) * txn.shares,
                ratio: (currentPrice - txn.pricePerShare) / txn.pricePerShare,
              }
            : null;
        return (
          <li key={txn.id} className="py-3 text-xs text-muted-foreground tabular-nums">
            <p className="flex items-baseline justify-between gap-3 text-sm text-foreground">
              <TransactionTypeTag type={txn.type} className="font-medium" />
              <span className="font-semibold whitespace-nowrap sensitive-amount">
                {CASH_SIGN[txn.type]}
                {formatCurrency(txn.totalAmount)}
              </span>
            </p>
            <p className="mt-1 flex flex-wrap gap-x-1.5">
              <span>{formatDate(txn.date)}</span>
              {txn.shares > 0 && txn.type !== "DIVIDEND" && txn.type !== "FEE" && (
                <>
                  <span aria-hidden>·</span>
                  <span className="sensitive-amount">
                    {formatShares(txn.shares)} {tTx("sharesShort")}
                    {txn.pricePerShare ? ` × ${formatCurrency(txn.pricePerShare)}` : ""}
                  </span>
                </>
              )}
            </p>
            {(gain || txn.fees > 0) && (
              <p className="mt-0.5 flex flex-wrap gap-x-3">
                {gain && (
                  <span>
                    {t("unrealized")}{" "}
                    <span className={cn("font-medium", gainTextClass(gain.amount))}>
                      <span className="sensitive-amount">
                        {gain.amount > 0 ? "+" : ""}
                        {formatCurrency(gain.amount)}
                      </span>{" "}
                      ({formatPercent(gain.ratio)})
                    </span>
                  </span>
                )}
                {txn.fees > 0 && (
                  <span>
                    {t.rich("fees", {
                      amount: formatCurrency(txn.fees),
                      val: (chunks) => <span className="sensitive-amount">{chunks}</span>,
                    })}
                  </span>
                )}
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
