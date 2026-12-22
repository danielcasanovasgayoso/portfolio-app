"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Clock,
  Loader2,
  MoreVertical,
  Pencil,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useFormatters } from "@/lib/use-formatters";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { deleteCashMovement } from "@/actions/wallet";
import { MovementForm } from "./MovementForm";
import type { SerializedCashMovement } from "@/services/wallet.service";

interface MovementsListProps {
  movements: SerializedCashMovement[];
}

export function MovementsList({ movements }: MovementsListProps) {
  const { formatCurrency, formatDate } = useFormatters();
  const t = useTranslations("wallet");
  const router = useRouter();
  const [editing, setEditing] = useState<SerializedCashMovement | null>(null);
  const [deleting, setDeleting] = useState<SerializedCashMovement | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleDelete = () => {
    if (!deleting) return;
    startTransition(async () => {
      const result = await deleteCashMovement(deleting.id);
      if (result.success) {
        setDeleting(null);
        router.refresh();
      }
    });
  };

  return (
    <>
      <ul className="divide-y divide-border overflow-hidden rounded-xl bg-card shadow-ambient">
        {movements.map((m) => {
          const isDeposit = m.type === "DEPOSIT";
          return (
            <li
              key={m.id}
              className="py-3 pr-2 pl-4 sm:pl-5"
            >
              <div className="flex items-center gap-2 min-[360px]:gap-3">
                {/* Not in the balance yet: a clock instead of an arrow. */}
                {m.isScheduled ? (
                  <Clock className="hidden h-5 w-5 shrink-0 min-[360px]:block text-muted-foreground" aria-hidden />
                ) : isDeposit ? (
                  <ArrowDownCircle className="hidden h-5 w-5 shrink-0 min-[360px]:block text-gain" aria-hidden />
                ) : (
                  <ArrowUpCircle className="hidden h-5 w-5 shrink-0 min-[360px]:block text-loss" aria-hidden />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium break-words text-foreground line-clamp-2">
                    {m.note || (isDeposit ? t("deposit") : t("withdrawal"))}
                  </p>
                  <p className="text-[12px] text-muted-foreground">
                    {formatDate(m.date)}
                    {m.isScheduled && ` · ${t("scheduled")}`}
                  </p>
                </div>
                <p
                  className={cn(
                    "font-semibold tabular-nums text-sm sensitive-amount shrink-0",
                    m.isScheduled ? "text-muted-foreground" : isDeposit ? "text-gain" : "text-loss"
                  )}
                >
                  {isDeposit ? "+" : "−"}
                  {formatCurrency(m.amount)}
                </p>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    aria-label={t("actions")}
                    className="inline-flex shrink-0 items-center justify-center h-10 w-10 rounded-md text-muted-foreground hover:bg-muted transition-colors"
                  >
                    <MoreVertical className="h-4 w-4" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => setEditing(m)}>
                      <Pencil className="h-4 w-4 mr-2" />
                      {t("edit")}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() => setDeleting(m)}
                    >
                      <Trash2 className="h-4 w-4 mr-2" />
                      {t("delete")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </li>
          );
        })}
      </ul>

      <MovementForm
        open={!!editing}
        onOpenChange={(open) => !open && setEditing(null)}
        movement={editing}
        onSuccess={() => router.refresh()}
      />

      <Dialog open={!!deleting} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>{t("deleteTitle")}</DialogTitle>
            <DialogDescription>{t("deleteConfirm")}</DialogDescription>
          </DialogHeader>
          {deleting && (
            <div className="rounded-lg bg-muted/50 p-3 text-sm flex justify-between">
              <span>{formatDate(deleting.date)}</span>
              <span
                className={cn(
                  "font-semibold tabular-nums sensitive-amount",
                  deleting.type === "DEPOSIT" ? "text-gain" : "text-loss"
                )}
              >
                {deleting.type === "DEPOSIT" ? "+" : "−"}
                {formatCurrency(deleting.amount)}
              </span>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)}>
              {t("cancel")}
            </Button>
            <Button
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
    </>
  );
}
