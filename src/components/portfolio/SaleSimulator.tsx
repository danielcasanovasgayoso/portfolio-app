"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DataRow } from "@/components/ui/data-row";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { gainTextClass } from "@/lib/formatters";
import { useFormatters } from "@/lib/use-formatters";
import { simulateSale, type SavingsBase } from "@/services/tax.calc";
import type { TaxPosition } from "@/services/tax-report.service";

interface SaleSimulatorProps {
  /** Positions with a market price. */
  positions: (TaxPosition & { price: number })[];
  /** What this year's sales and dividends already add to the tax base. */
  base: SavingsBase;
}

/** Estimates the gain, tax and net proceeds of selling part of a position. */
export function SaleSimulator({ positions, base }: SaleSimulatorProps) {
  const t = useTranslations("tax");
  const { formatCurrency, formatShares } = useFormatters();
  const [assetId, setAssetId] = useState(positions[0].assetId);
  const [amount, setAmount] = useState("");

  const position = positions.find((p) => p.assetId === assetId) ?? positions[0];
  const requested = Number(amount);
  const invalid = !(requested >= 0);
  const sale = simulateSale(position.lots, position.price, invalid ? 0 : requested, base);
  const exceeds = requested > position.marketValue + 0.01;

  const rows = [
    { label: t("shares"), value: formatShares(sale.shares) },
    { label: t("cost"), value: formatCurrency(sale.cost) },
    { label: t("gain"), value: formatCurrency(sale.gain), tone: sale.gain },
    { label: t("estimatedTax"), value: formatCurrency(sale.tax) },
    { label: t("netProceeds"), value: formatCurrency(sale.net), strong: true },
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("simulator")}</CardTitle>
        <p className="text-xs text-muted-foreground">{t("simulatorHint")}</p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label>{t("asset")}</Label>
          <Select value={assetId} onValueChange={(v) => setAssetId(String(v))}>
            <SelectTrigger aria-label={t("asset")} className="w-full">
              <SelectValue>{position.name}</SelectValue>
            </SelectTrigger>
            <SelectContent align="start" alignItemWithTrigger={false}>
              {positions.map((p) => (
                <SelectItem key={p.assetId} value={p.assetId}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="sale-amount">{t("amountToSell")}</Label>
          <div className="flex gap-2">
            <Input
              id="sale-amount"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(",", "."))}
              aria-invalid={invalid || exceeds}
              aria-describedby="sale-amount-hint"
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => setAmount(position.marketValue.toFixed(2))}
            >
              {t("sellAll")}
            </Button>
          </div>
          <p
            id="sale-amount-hint"
            className={cn(
              "text-xs",
              exceeds ? "text-loss" : "text-muted-foreground sensitive-amount"
            )}
          >
            {exceeds
              ? t("exceedsPosition")
              : t("available", { amount: formatCurrency(position.marketValue) })}
          </p>
        </div>

        <dl aria-live="polite">
          {rows.map((row) => (
            <DataRow
              key={row.label}
              label={row.label}
              strong={row.strong}
              valueClassName={row.tone === undefined ? undefined : gainTextClass(row.tone)}
              sensitive
            >
              {row.value}
            </DataRow>
          ))}
        </dl>
        {sale.gain < 0 && (
          <p className="text-xs text-muted-foreground">{t("repurchaseNote")}</p>
        )}
      </CardContent>
    </Card>
  );
}
