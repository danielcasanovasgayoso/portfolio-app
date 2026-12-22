"use client";

import { useState, useMemo } from "react";
import { useTranslations } from "next-intl";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useFormatters } from "@/lib/use-formatters";
import type { ScheduleRow } from "@/services/mortgage.service";

const PER_PAGE = 12;

export function AmortizationTable({ schedule }: { schedule: ScheduleRow[] }) {
  const { formatCurrency, formatDate } = useFormatters();
  const t = useTranslations("realEstate");

  // Default to the page containing the first pending installment.
  const firstPendingIdx = useMemo(
    () => schedule.findIndex((r) => r.status === "PENDING"),
    [schedule]
  );
  const initialPage =
    firstPendingIdx >= 0 ? Math.floor(firstPendingIdx / PER_PAGE) : 0;
  const [page, setPage] = useState(initialPage);

  const pageCount = Math.ceil(schedule.length / PER_PAGE);
  const rows = schedule.slice(page * PER_PAGE, page * PER_PAGE + PER_PAGE);

  return (
    <div className="space-y-3">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>#</TableHead>
            <TableHead>{t("date")}</TableHead>
            <TableHead className="text-right">{t("payment")}</TableHead>
            <TableHead className="text-right">{t("interest")}</TableHead>
            <TableHead className="text-right">{t("principal")}</TableHead>
            <TableHead className="text-right">{t("balance")}</TableHead>
            <TableHead className="text-center">{t("status")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.index}>
              <TableCell className="text-muted-foreground">{row.index}</TableCell>
              <TableCell className="tabular-nums">{formatDate(row.paymentDate)}</TableCell>
              <TableCell className="text-right tabular-nums">
                <span className="sensitive-amount">{formatCurrency(row.payment)}</span>
              </TableCell>
              <TableCell className="text-right text-muted-foreground tabular-nums">
                <span className="sensitive-amount">{formatCurrency(row.interest)}</span>
              </TableCell>
              <TableCell className="text-right tabular-nums">
                <span className="sensitive-amount">{formatCurrency(row.principal)}</span>
              </TableCell>
              <TableCell className="text-right font-medium tabular-nums">
                <span className="sensitive-amount">{formatCurrency(row.balance)}</span>
              </TableCell>
              <TableCell className="text-center">
                <Badge variant={row.status === "PAID" ? "growth" : "secondary"}>
                  {row.status === "PAID" ? t("paid") : t("pending")}
                </Badge>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      {pageCount > 1 && (
        <div className="flex items-center justify-between">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            disabled={page === 0}
          >
            {t("previous")}
          </Button>
          <span className="text-sm text-muted-foreground">
            {page + 1} / {pageCount}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
            disabled={page >= pageCount - 1}
          >
            {t("next")}
          </Button>
        </div>
      )}
    </div>
  );
}
