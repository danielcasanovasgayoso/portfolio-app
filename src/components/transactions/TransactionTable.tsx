"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { ReceiptText } from "lucide-react";
import { useFormatters } from "@/lib/use-formatters";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TransactionActions } from "./TransactionActions";
import { TransactionRow } from "./TransactionRow";
import { TransactionForm } from "./TransactionForm";
import { DeleteTransactionDialog } from "./DeleteTransactionDialog";
import { TransactionTypeTag } from "./transaction-type";
import type { SerializedTransaction } from "@/types/transaction";
import type { Asset } from "@prisma/client";

interface TransactionTableProps {
  transactions: SerializedTransaction[];
  assets: Pick<Asset, "id" | "name" | "isin" | "ticker" | "category">[];
  /** Whether the list is filtered, to explain why it is empty. */
  filtered?: boolean;
  onTransactionChange?: () => void;
}

export function TransactionTable({
  transactions,
  assets,
  filtered = false,
  onTransactionChange,
}: TransactionTableProps) {
  const { formatCurrency, formatShares, formatDate } = useFormatters();
  const t = useTranslations("transactions");
  const [editing, setEditing] = useState<SerializedTransaction | null>(null);
  const [deleting, setDeleting] = useState<SerializedTransaction | null>(null);

  if (transactions.length === 0) {
    return (
      <div className="flex flex-col items-center rounded-xl bg-card px-4 py-12 text-center shadow-ambient">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-muted">
          <ReceiptText className="h-6 w-6 text-muted-foreground" aria-hidden />
        </div>
        <h2 className="mb-1 text-lg font-semibold">{t("emptyTitle")}</h2>
        <p className="max-w-sm text-sm text-muted-foreground">
          {filtered ? t("emptyFiltered") : t("emptyDescription")}
        </p>
      </div>
    );
  }

  return (
    <>
      {/* Phones: one compact row per transaction */}
      <ul className="divide-y divide-border overflow-hidden rounded-xl bg-card shadow-ambient md:hidden">
        {transactions.map((transaction) => (
          <TransactionRow
            key={transaction.id}
            transaction={transaction}
            onEdit={setEditing}
            onDelete={setDeleting}
          />
        ))}
      </ul>

      <div className="hidden overflow-hidden rounded-xl bg-card shadow-ambient md:block">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50 hover:bg-muted/50">
              <TableHead className="pl-5">{t("date")}</TableHead>
              <TableHead>{t("type")}</TableHead>
              <TableHead>{t("asset")}</TableHead>
              <TableHead className="text-right">{t("shares")}</TableHead>
              <TableHead className="text-right">{t("price")}</TableHead>
              <TableHead className="text-right">{t("fees")}</TableHead>
              <TableHead className="text-right">{t("total")}</TableHead>
              <TableHead className="w-12">
                <span className="sr-only">{t("actions")}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {transactions.map((transaction) => (
              <TableRow key={transaction.id}>
                <TableCell className="pl-5 tabular-nums text-muted-foreground">
                  {formatDate(transaction.date)}
                </TableCell>
                <TableCell>
                  <TransactionTypeTag type={transaction.type} />
                </TableCell>
                {/* Takes the room the other columns leave, then truncates. */}
                <TableCell className="w-full max-w-0">
                  <p className="truncate font-medium" title={transaction.asset.name}>
                    {transaction.asset.name}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {transaction.asset.ticker || transaction.asset.isin}
                  </p>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {transaction.shares > 0 ? (
                    <span className="sensitive-amount">{formatShares(transaction.shares)}</span>
                  ) : (
                    "—"
                  )}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {transaction.pricePerShare ? (
                    <span className="sensitive-amount">
                      {formatCurrency(transaction.pricePerShare)}
                    </span>
                  ) : (
                    "—"
                  )}
                </TableCell>
                <TableCell className="text-right tabular-nums text-muted-foreground">
                  {transaction.fees ? (
                    <span className="sensitive-amount">{formatCurrency(transaction.fees)}</span>
                  ) : (
                    "—"
                  )}
                </TableCell>
                <TableCell className="text-right font-semibold tabular-nums">
                  <span className="sensitive-amount">
                    {formatCurrency(transaction.totalAmount)}
                  </span>
                </TableCell>
                <TableCell className="py-1">
                  <TransactionActions
                    onEdit={() => setEditing(transaction)}
                    onDelete={() => setDeleting(transaction)}
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <TransactionForm
        open={!!editing}
        onOpenChange={(open) => !open && setEditing(null)}
        transaction={editing}
        assets={assets}
        onSuccess={onTransactionChange}
      />

      <DeleteTransactionDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        transaction={deleting}
        onSuccess={onTransactionChange}
      />
    </>
  );
}
