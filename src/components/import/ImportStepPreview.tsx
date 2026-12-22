"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { format } from "date-fns";
import { AlertTriangle, ArrowLeft, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Notice } from "@/components/ui/notice";
import { TransactionTypeTag } from "@/components/transactions/transaction-type";
import { useFormatters } from "@/lib/use-formatters";
import { cancelImport } from "@/actions/import";
import type { ImportBatchSummary, ImportPreviewItem } from "@/types/import";

interface ImportStepPreviewProps {
  batchId: string;
  summary: ImportBatchSummary;
  items: ImportPreviewItem[];
  onConfirm: (selectedIds: string[]) => void;
  onBack: () => void;
  onCancel: () => void;
}

export function ImportStepPreview({
  batchId,
  summary,
  items,
  onConfirm,
  onBack,
  onCancel,
}: ImportStepPreviewProps) {
  const { formatCurrency, formatShares } = useFormatters();
  const t = useTranslations("import");
  const tCommon = useTranslations("common");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    new Set(items.filter((i) => !i.isDuplicate).map((i) => i.id))
  );

  const toggleItem = (id: string) => {
    const newSelected = new Set(selectedIds);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedIds(newSelected);
  };

  const toggleAll = () => {
    if (selectedIds.size === items.filter((i) => !i.isDuplicate).length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(items.filter((i) => !i.isDuplicate).map((i) => i.id)));
    }
  };

  const handleCancel = async () => {
    await cancelImport(batchId);
    onCancel();
  };

  const validItems = items.filter((i) => !i.isDuplicate);
  const allSelected = selectedIds.size === validItems.length && validItems.length > 0;

  return (
    <div className="space-y-4">
      {/* Summary */}
      <Card>
        <CardHeader>
          <CardTitle>{t("importPreview")}</CardTitle>
          <CardDescription>
            {t("reviewTransactions")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-md border border-border p-3">
              <div className="text-2xl font-bold">{summary.totalEmails}</div>
              <div className="text-sm text-muted-foreground">{t("emailsFetched")}</div>
            </div>
            <div className="rounded-md border border-border p-3">
              <div className="text-2xl font-bold text-gain">
                {summary.validTransactions}
              </div>
              <div className="text-sm text-muted-foreground">
                {t("newTransactions")}
              </div>
            </div>
            <div className="rounded-md border border-border p-3">
              <div className="text-2xl font-bold text-amber-700 dark:text-amber-300">
                {summary.duplicateTransactions}
              </div>
              <div className="text-sm text-muted-foreground">{t("duplicates")}</div>
            </div>
          </div>

          {summary.errors.length > 0 && (
            <Notice tone="warning" className="mt-4">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4" />
                <span className="font-medium">
                  {t("parseErrors", { count: summary.errors.length })}
                </span>
              </div>
              <ul className="mt-2 space-y-1">
                {summary.errors.map((err, idx) => (
                  <li key={idx} className="truncate">
                    <span className="font-medium">{err.subject?.slice(0, 50)}...</span>
                    <br />
                    <span className="text-xs opacity-75">{err.error}</span>
                  </li>
                ))}
              </ul>
            </Notice>
          )}
        </CardContent>
      </Card>

      {/* Transaction list */}
      <Card>
        <CardHeader>
          <CardTitle>{t("transactionsToImport")}</CardTitle>
          <CardDescription>
            {t("selectedOf", { selected: selectedIds.size, total: validItems.length })}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {items.length === 0 ? (
            <div className="py-8 text-center text-muted-foreground">
              {t("noTransactionsFound")}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-12">
                    <Checkbox
                      checked={allSelected}
                      onCheckedChange={toggleAll}
                      aria-label={t("selectAll")}
                    />
                  </TableHead>
                  <TableHead>{t("columnDate")}</TableHead>
                  <TableHead>{t("columnType")}</TableHead>
                  <TableHead>{t("columnAsset")}</TableHead>
                  <TableHead className="text-right">{t("columnShares")}</TableHead>
                  <TableHead className="text-right">{t("columnAmount")}</TableHead>
                  <TableHead>{t("columnStatus")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => (
                  <TableRow
                    key={item.id}
                    className={item.isDuplicate ? "opacity-50" : ""}
                  >
                    <TableCell>
                      <Checkbox
                        checked={selectedIds.has(item.id)}
                        onCheckedChange={() => toggleItem(item.id)}
                        disabled={item.isDuplicate}
                        aria-label={t("selectItem", { name: item.transaction.name })}
                      />
                    </TableCell>
                    <TableCell>
                      {format(new Date(item.transaction.date), "dd/MM/yyyy")}
                    </TableCell>
                    <TableCell>
                      <TransactionTypeTag type={item.transaction.type} />
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="font-medium truncate max-w-[200px]">
                          {item.transaction.name}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {item.transaction.isin}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatShares(item.transaction.shares)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatCurrency(item.transaction.totalAmount)}
                    </TableCell>
                    <TableCell>
                      {item.isDuplicate ? (
                        <Badge variant="outline" className="text-amber-700 dark:text-amber-300">
                          {t("statusDuplicate")}
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-gain">
                          {t("statusNew")}
                        </Badge>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Actions */}
      <div className="flex flex-wrap justify-between gap-2">
        <div className="flex gap-2">
          <Button variant="outline" onClick={onBack}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            {t("back")}
          </Button>
          <Button variant="ghost" onClick={handleCancel}>
            <X className="mr-2 h-4 w-4" />
            {tCommon("cancel")}
          </Button>
        </div>
        <Button
          onClick={() => onConfirm(Array.from(selectedIds))}
          disabled={selectedIds.size === 0}
        >
          <Check className="mr-2 h-4 w-4" />
          {t("importCount", { count: selectedIds.size })}
        </Button>
      </div>
    </div>
  );
}
