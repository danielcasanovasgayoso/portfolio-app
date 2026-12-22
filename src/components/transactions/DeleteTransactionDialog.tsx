"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { Loader2, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DataRow } from "@/components/ui/data-row";
import { useFormatters } from "@/lib/use-formatters";
import { deleteTransaction } from "@/actions/transactions";
import { useTransactionTypeLabel } from "./transaction-type";
import type { SerializedTransaction } from "@/types/transaction";

interface DeleteTransactionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  transaction: SerializedTransaction | null;
  onSuccess?: () => void;
}

export function DeleteTransactionDialog({
  open,
  onOpenChange,
  transaction,
  onSuccess,
}: DeleteTransactionDialogProps) {
  const { formatCurrency, formatShares, formatDate } = useFormatters();
  const t = useTranslations("transactions");
  const typeLabel = useTransactionTypeLabel();
  const [isPending, startTransition] = useTransition();

  if (!transaction) return null;

  const handleDelete = () => {
    startTransition(async () => {
      const result = await deleteTransaction(transaction.id);
      if (result.success) {
        onOpenChange(false);
        onSuccess?.();
      }
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-destructive" />
            {t("deleteTitle")}
          </DialogTitle>
          <DialogDescription>
            {t("deleteConfirm")}
          </DialogDescription>
        </DialogHeader>

        <dl className="rounded-md bg-muted/50 px-4 py-1">
          <DataRow label={t("asset")} wrap>
            {transaction.asset.name}
          </DataRow>
          <DataRow label={t("type")}>{typeLabel(transaction.type)}</DataRow>
          <DataRow label={t("date")}>{formatDate(transaction.date)}</DataRow>
          {transaction.shares > 0 && (
            <DataRow label={t("shares")} sensitive>
              {formatShares(transaction.shares)}
            </DataRow>
          )}
          <DataRow label={t("total")} sensitive>
            {formatCurrency(transaction.totalAmount)}
          </DataRow>
        </dl>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isPending}
          >
            {t("cancel")}
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={handleDelete}
            disabled={isPending}
          >
            {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t("delete")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
