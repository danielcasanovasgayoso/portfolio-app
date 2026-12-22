"use client";

import { useTranslations } from "next-intl";
import { useFormatters } from "@/lib/use-formatters";
import { TransactionActions } from "./TransactionActions";
import { TransactionTypeTag } from "./transaction-type";
import type { SerializedTransaction } from "@/types/transaction";

interface TransactionRowProps {
  transaction: SerializedTransaction;
  onEdit: (transaction: SerializedTransaction) => void;
  onDelete: (transaction: SerializedTransaction) => void;
}

/** List item for one transaction on phones. */
export function TransactionRow({ transaction, onEdit, onDelete }: TransactionRowProps) {
  const { formatCurrency, formatShares, formatDate } = useFormatters();
  const t = useTranslations("transactions");
  const { asset, type, date, shares, pricePerShare, totalAmount, fees } = transaction;

  return (
    <li className="flex items-center gap-2 py-3 pr-2 pl-4">
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <p className="min-w-0 text-sm font-semibold break-words line-clamp-2">{asset.name}</p>
          <p className="shrink-0 text-sm font-semibold tabular-nums sensitive-amount">
            {formatCurrency(totalAmount)}
          </p>
        </div>
        <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
          <TransactionTypeTag type={type} />
          <span aria-hidden>·</span>
          <span className="tabular-nums">{formatDate(date)}</span>
        </p>
        {/* Dividends and fees may carry no shares. */}
        {(shares > 0 || !!fees) && (
          <p className="mt-0.5 flex flex-wrap gap-x-1.5 text-xs text-muted-foreground tabular-nums">
            {shares > 0 && (
              <span className="sensitive-amount">
                {formatShares(shares)} {t("sharesShort")}
                {pricePerShare ? ` × ${formatCurrency(pricePerShare)}` : ""}
              </span>
            )}
            {!!fees && (
              <span className="sensitive-amount">
                {t("feeAmount", { amount: formatCurrency(fees) })}
              </span>
            )}
          </p>
        )}
      </div>
      <TransactionActions
        onEdit={() => onEdit(transaction)}
        onDelete={() => onDelete(transaction)}
      />
    </li>
  );
}
