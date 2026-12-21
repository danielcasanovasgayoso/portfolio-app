"use client";

import { useEffect, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useTranslations } from "next-intl";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Form } from "@/components/ui/form";
import {
  TransactionCreateSchema,
  type TransactionCreateInput,
} from "@/lib/validators";
import { createTransaction, updateTransaction } from "@/actions/transactions";
import { totalFromPrice } from "@/lib/transaction-amount";
import { useActionError } from "@/lib/use-action-error";
import { TransactionFormFields } from "./TransactionFormFields";
import type { SerializedTransaction } from "@/types/transaction";
import type { Asset } from "@prisma/client";

interface TransactionFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  transaction?: SerializedTransaction | null;
  assets: Pick<Asset, "id" | "name" | "isin" | "ticker" | "category">[];
  onSuccess?: () => void;
}

const defaultValues: TransactionCreateInput = {
  assetId: "",
  type: "BUY",
  date: new Date(),
  shares: "",
  pricePerShare: "",
  totalAmount: "",
  fees: "",
  walletSync: false,
  newAssetName: "",
  newAssetIsin: "",
  newAssetCategory: "FUND",
};

export function TransactionForm({
  open,
  onOpenChange,
  transaction,
  assets,
  onSuccess,
}: TransactionFormProps) {
  const t = useTranslations("transactions");
  const translateError = useActionError();
  const [isPending, startTransition] = useTransition();
  const isEditing = !!transaction;

  const form = useForm<TransactionCreateInput>({
    resolver: zodResolver(TransactionCreateSchema),
    defaultValues,
  });

  const watchedShares = useWatch({ control: form.control, name: "shares" });
  const watchedPricePerShare = useWatch({
    control: form.control,
    name: "pricePerShare",
  });
  const watchedFees = useWatch({ control: form.control, name: "fees" });
  const watchedType = useWatch({ control: form.control, name: "type" });

  // Auto-calculate the total amount from shares, price and fees
  useEffect(() => {
    const shares = parseFloat(watchedShares);
    const price = parseFloat(watchedPricePerShare || "");
    if (!isNaN(shares) && !isNaN(price)) {
      const fees = parseFloat(watchedFees || "") || 0;
      const total = totalFromPrice(watchedType, shares, price, fees).toFixed(2);
      form.setValue("totalAmount", total);
    }
  }, [watchedShares, watchedPricePerShare, watchedFees, watchedType, form]);

  // Reset form when transaction changes
  useEffect(() => {
    if (transaction) {
      form.reset({
        assetId: transaction.assetId,
        type: transaction.type,
        date: new Date(transaction.date),
        shares: String(transaction.shares),
        pricePerShare: transaction.pricePerShare
          ? String(transaction.pricePerShare)
          : "",
        totalAmount: String(transaction.totalAmount),
        fees: transaction.fees ? String(transaction.fees) : "",
        walletSync: false,
        newAssetName: "",
        newAssetIsin: "",
        newAssetCategory: "FUND",
      });
    } else {
      form.reset(defaultValues);
    }
  }, [transaction, form]);

  const onSubmit = (data: TransactionCreateInput) => {
    // The calendar yields a Date at the user's local midnight. Pin it to UTC
    // midnight of the same calendar day here (client side, where the getters
    // read the user's timezone) so the server doesn't shift it a day back.
    const d = data.date;
    const payload = {
      ...data,
      date: new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())),
    };
    startTransition(async () => {
      const result = isEditing
        ? await updateTransaction(transaction.id, payload)
        : await createTransaction(payload);

      if (result.success) {
        onOpenChange(false);
        onSuccess?.();
      } else {
        form.setError("root", { message: translateError(result) });
      }
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? t("editTransaction") : t("addTransaction")}
          </DialogTitle>
          <DialogDescription>
            {isEditing ? t("editDescription") : t("addDescription")}
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <TransactionFormFields form={form} assets={assets} />

            {form.formState.errors.root && (
              <p className="text-sm text-destructive">
                {form.formState.errors.root.message}
              </p>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                {t("cancel")}
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {isEditing ? t("saveChanges") : t("addTransaction")}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
