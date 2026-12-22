"use client";

import { useTranslations } from "next-intl";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DatePicker } from "@/components/ui/date-picker";
import { Checkbox } from "@/components/ui/checkbox";
import { TRANSACTION_TYPES, useTransactionTypeLabel } from "./transaction-type";
import type { UseFormReturn } from "react-hook-form";
import type { TransactionCreateInput } from "@/lib/validators";
import type { Asset } from "@prisma/client";

const NEW_ASSET_ID = "__new__";
const categoryKeys = ["FUND", "ETF", "STOCK", "PENSION"] as const;

interface TransactionFormFieldsProps {
  form: UseFormReturn<TransactionCreateInput>;
  assets: Pick<Asset, "id" | "name" | "isin" | "ticker" | "category">[];
  /** Offer mirroring the cash leg in the Wallet (create flow only). */
  showWalletSync?: boolean;
}

export { NEW_ASSET_ID };

export function TransactionFormFields({
  form,
  assets,
  showWalletSync = false,
}: TransactionFormFieldsProps) {
  const t = useTranslations("transactions");
  const tAssets = useTranslations("assets");
  const typeLabel = useTransactionTypeLabel();

  const watchedAssetId = form.watch("assetId");
  const watchedType = form.watch("type");
  const walletSyncLabel =
    watchedType === "BUY"
      ? t("walletSyncBuy")
      : watchedType === "SELL"
        ? t("walletSyncSell")
        : null;
  const isNewAsset = watchedAssetId === NEW_ASSET_ID;

  const categoryLabels: Record<string, string> = {
    FUND: tAssets("classFund"),
    ETF: tAssets("classEtf"),
    STOCK: tAssets("classStock"),
    PENSION: tAssets("classPension"),
  };

  return (
    <>
      {/* Asset */}
      <FormField
        control={form.control}
        name="assetId"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t("asset")}</FormLabel>
            <Select value={field.value} onValueChange={field.onChange}>
              <FormControl>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder={t("selectAsset")}>
                    {field.value === NEW_ASSET_ID
                      ? t("createNewAsset")
                      : assets.find((a) => a.id === field.value)?.name ||
                        t("selectAsset")}
                  </SelectValue>
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                <SelectItem value={NEW_ASSET_ID}>
                  + {t("createNewAsset")}
                </SelectItem>
                {assets.map((asset) => (
                  <SelectItem key={asset.id} value={asset.id}>
                    {asset.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FormMessage />
          </FormItem>
        )}
      />

      {/* New asset fields */}
      {isNewAsset && (
        <div className="grid grid-cols-2 gap-4 rounded-md border border-border bg-muted/50 p-3">
          <FormField
            control={form.control}
            name="newAssetName"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{tAssets("name")}</FormLabel>
                <FormControl>
                  <Input
                    placeholder={tAssets("namePlaceholder")}
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="newAssetIsin"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{tAssets("isin")}</FormLabel>
                <FormControl>
                  <Input
                    placeholder={tAssets("isinPlaceholder")}
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="newAssetCategory"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{tAssets("category")}</FormLabel>
                <Select
                  value={field.value || "FUND"}
                  onValueChange={field.onChange}
                >
                  <FormControl>
                    <SelectTrigger className="w-full">
                      <SelectValue>
                        {categoryLabels[field.value || "FUND"]}
                      </SelectValue>
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {categoryKeys.map((cat) => (
                      <SelectItem key={cat} value={cat}>
                        {categoryLabels[cat]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
      )}

      {/* Date and Type */}
      <div className="grid grid-cols-2 gap-4">
        <FormField
          control={form.control}
          name="date"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t("date")}</FormLabel>
              <FormControl>
                <DatePicker value={field.value} onChange={field.onChange} placeholder={t("pickDate")} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="type"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t("type")}</FormLabel>
              <Select value={field.value} onValueChange={field.onChange}>
                <FormControl>
                  <SelectTrigger className="w-full">
                    <SelectValue>
                      {field.value ? typeLabel(field.value) : t("selectType")}
                    </SelectValue>
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {TRANSACTION_TYPES.map((type) => (
                    <SelectItem key={type} value={type}>
                      {typeLabel(type)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>

      {/* Shares and Price per Share */}
      <div className="grid grid-cols-2 gap-4">
        <FormField
          control={form.control}
          name="shares"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t("shares")}</FormLabel>
              <FormControl>
                <Input
                  type="text"
                  inputMode="decimal"
                  placeholder="0.0000"
                  {...field}
                  onChange={(e) => field.onChange(e.target.value.replace(",", "."))}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="pricePerShare"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t("pricePerShare")}</FormLabel>
              <FormControl>
                <Input
                  type="text"
                  inputMode="decimal"
                  placeholder="0.00"
                  {...field}
                  onChange={(e) => field.onChange(e.target.value.replace(",", "."))}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>

      {/* Fees */}
      <FormField
        control={form.control}
        name="fees"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t("fees")}</FormLabel>
            <FormControl>
              <Input
                type="text"
                inputMode="decimal"
                placeholder="0.00"
                {...field}
                onChange={(e) => field.onChange(e.target.value.replace(",", "."))}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      {/* Total Amount */}
      <FormField
        control={form.control}
        name="totalAmount"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t("totalAmount")}</FormLabel>
            <FormControl>
              <Input
                type="text"
                inputMode="decimal"
                placeholder="0.00"
                {...field}
                onChange={(e) => field.onChange(e.target.value.replace(",", "."))}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      {/* Optional cash leg in the Wallet (only on create, for BUY/SELL) */}
      {showWalletSync && walletSyncLabel && (
        <FormField
          control={form.control}
          name="walletSync"
          render={({ field }) => (
            <FormItem>
              <FormControl>
                <label className="flex cursor-pointer items-start gap-3 rounded-md border border-input bg-card p-3 text-sm">
                  <Checkbox
                    checked={!!field.value}
                    onCheckedChange={(checked) => field.onChange(checked === true)}
                  />
                  <span className="flex-1">
                    {walletSyncLabel}
                    <span className="block text-xs text-muted-foreground mt-0.5">
                      {t("walletSyncHint")}
                    </span>
                  </span>
                </label>
              </FormControl>
            </FormItem>
          )}
        />
      )}
    </>
  );
}
