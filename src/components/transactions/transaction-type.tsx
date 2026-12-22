"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import type { TransactionType } from "@/types/transaction";

export const TRANSACTION_TYPES = [
  "BUY",
  "SELL",
  "TRANSFER_IN",
  "TRANSFER_OUT",
  "DIVIDEND",
  "FEE",
] as const satisfies readonly TransactionType[];

const LABEL_KEYS = {
  BUY: "typeBuy",
  SELL: "typeSell",
  TRANSFER_IN: "typeTransferIn",
  TRANSFER_OUT: "typeTransferOut",
  DIVIDEND: "typeDividend",
  FEE: "typeFee",
} as const satisfies Record<TransactionType, string>;

const DOT_COLORS: Record<TransactionType, string> = {
  BUY: "bg-emerald-500",
  SELL: "bg-red-500",
  TRANSFER_IN: "bg-violet-500",
  TRANSFER_OUT: "bg-violet-500",
  DIVIDEND: "bg-sky-500",
  FEE: "bg-orange-500",
};

/** Localized name of a transaction type. */
export function useTransactionTypeLabel(): (type: TransactionType) => string {
  const t = useTranslations("transactions");
  return (type) => t(LABEL_KEYS[type]);
}

/** Type name next to a colored dot, in the color of the surrounding text. */
export function TransactionTypeTag({
  type,
  className,
}: {
  type: TransactionType;
  className?: string;
}) {
  const label = useTransactionTypeLabel();
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap", className)}>
      <span aria-hidden className={cn("h-2 w-2 shrink-0 rounded-full", DOT_COLORS[type])} />
      {label(type)}
    </span>
  );
}
