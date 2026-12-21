// Wallet domain: cash deposits and withdrawals.

import { z } from "zod";
import { scopedDb } from "@/lib/scoped-db";
import { getCashMovements, getWalletSummary } from "@/services/wallet.service";
import {
  createCashMovement,
  deleteCashMovement,
  updateCashMovement,
} from "@/actions/wallet";
import {
  ToolError,
  dayString,
  decimalString,
  defineTool,
  localDay,
  toDay,
  unwrap,
  type ToolContext,
} from "../define-tool";

const movementType = z.enum(["DEPOSIT", "WITHDRAWAL"]);

export function registerWalletTools(ctx: ToolContext) {
  defineTool(
    ctx,
    "get_wallet",
    {
      title: "Wallet",
      description:
        "Cash wallet: balance and deposits/withdrawals up to today, and the " +
        "movements (newest first), optionally filtered by date. Movements dated " +
        "in the future are flagged scheduled and are not in the balance.",
      inputSchema: z.object({
        from: dayString.optional().describe("First day, inclusive (YYYY-MM-DD)."),
        to: dayString.optional().describe("Last day, inclusive (YYYY-MM-DD)."),
        limit: z.number().int().min(1).max(500).default(50),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ from, to, limit }) => {
      const [summary, movements] = await Promise.all([
        getWalletSummary(ctx.user.id),
        getCashMovements(ctx.user.id),
      ]);
      const filtered = movements
        .map((m) => ({ id: m.id, date: m.date.slice(0, 10), type: m.type, amount: m.amount, note: m.note, scheduled: m.isScheduled }))
        .filter((m) => (!from || m.date >= from) && (!to || m.date <= to));
      return {
        currency: "EUR",
        summary,
        totalMatching: filtered.length,
        movements: filtered.slice(0, limit),
      };
    }
  );

  defineTool(
    ctx,
    "add_cash_movement",
    {
      title: "Add cash movement",
      description: "Records a cash deposit into or withdrawal from the wallet.",
      inputSchema: z.object({
        type: movementType,
        date: dayString.describe("YYYY-MM-DD"),
        amount: z.number().positive().describe("Positive amount in EUR; the sign comes from type."),
        note: z.string().max(200).optional(),
      }),
    },
    async ({ type, date, amount, note }) =>
      unwrap(
        await createCashMovement({
          type,
          date: localDay(date),
          amount: decimalString(amount, 4),
          note,
        })
      )
  );

  defineTool(
    ctx,
    "update_cash_movement",
    {
      title: "Update cash movement",
      description: "Changes a wallet movement. Fields left out keep their value.",
      inputSchema: z.object({
        id: z.string().describe("Movement id, from get_wallet."),
        type: movementType.optional(),
        date: dayString.optional(),
        amount: z.number().positive().optional(),
        note: z.string().max(200).nullable().optional().describe("null clears the note."),
      }),
      annotations: { idempotentHint: true },
    },
    async ({ id, ...changes }) => {
      const existing = await scopedDb(ctx.user.id).cashMovement.findFirst({ where: { id } });
      if (!existing) throw new ToolError("Movement not found");
      return unwrap(
        await updateCashMovement(id, {
          type: changes.type ?? existing.type,
          date: localDay(changes.date ?? toDay(existing.date)),
          amount: decimalString(changes.amount ?? Number(existing.amount), 4),
          note: changes.note === undefined ? existing.note ?? undefined : changes.note ?? "",
        })
      );
    }
  );

  defineTool(
    ctx,
    "delete_cash_movement",
    {
      title: "Delete cash movement",
      description: "Deletes a wallet movement permanently.",
      inputSchema: z.object({ id: z.string().describe("Movement id, from get_wallet.") }),
      annotations: { destructiveHint: true, idempotentHint: true },
    },
    async ({ id }) => unwrap(await deleteCashMovement(id))
  );
}
