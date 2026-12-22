"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { SubPageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import {
  TransactionCreateSchema,
  type TransactionCreateInput,
} from "@/lib/validators";
import { createTransaction, getAssets } from "@/actions/transactions";
import { totalFromPrice } from "@/lib/transaction-amount";
import { useActionError } from "@/lib/use-action-error";
import { toUtcMidnight } from "@/lib/utils";
import { TransactionFormFields } from "@/components/transactions/TransactionFormFields";
import type { Asset } from "@prisma/client";

export default function AddTransactionPage() {
  const t = useTranslations("transactions");
  const translateError = useActionError();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [assets, setAssets] = useState<
    Pick<Asset, "id" | "name" | "isin" | "ticker" | "category">[]
  >([]);
  const [loading, setLoading] = useState(true);

  const form = useForm<TransactionCreateInput>({
    resolver: zodResolver(TransactionCreateSchema),
    defaultValues: {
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
    },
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

  useEffect(() => {
    getAssets().then((data) => {
      setAssets(data);
      setLoading(false);
    });
  }, []);

  const onSubmit = (data: TransactionCreateInput) => {
    // Pin the calendar's local midnight to UTC here, where the getters read the
    // user's timezone, so the server doesn't shift it a day back.
    const payload = { ...data, date: toUtcMidnight(data.date) };
    startTransition(async () => {
      const result = await createTransaction(payload);
      if (result.success) {
        router.push("/investments");
      } else {
        form.setError("root", { message: translateError(result) });
      }
    });
  };

  return (
    <div className="min-h-screen pb-nav">
      <SubPageHeader
        title={t("newTransaction")}
        backHref="/investments"
        backLabel={t("backToInvestments")}
      />

      <main className="p-4 max-w-lg mx-auto">
        {loading ? (
          <div className="space-y-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-16 animate-pulse rounded-lg bg-muted"
              />
            ))}
          </div>
        ) : (
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <TransactionFormFields form={form} assets={assets} showWalletSync />

              {form.formState.errors.root && (
                <p className="text-sm text-destructive">
                  {form.formState.errors.root.message}
                </p>
              )}

              <Button
                type="submit"
                disabled={isPending}
                className="w-full"
              >
                {isPending && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                {t("addTransaction")}
              </Button>
            </form>
          </Form>
        )}
      </main>
    </div>
  );
}
