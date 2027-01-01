import { z } from "zod";
import { getPersonalItem, getPersonalOverview } from "@/services/personal.service";
import { deletePersonalItem, savePersonalItem } from "@/actions/personal";
import { personalSnapshot } from "@/services/personal.calc";
import {
  assetSchema,
  eventSchema,
  identitySchema,
  personalLoanSchema,
  PersonalItemSchema,
  todayISO,
  valuationSchema,
  type PersonalItem,
  type PersonalRecord,
} from "@/lib/personal";
import { defineTool, ToolError, unwrap, type ToolContext } from "../define-tool";

// Reuse the app's field constraints. Dated entries have their own tools, so an
// edit to an assumption cannot discard the user's appraisals or repayments.
const a = assetSchema.shape;
const l = personalLoanSchema.shape;
const assetFields = z.strictObject({
  type: a.type,
  purchase: a.purchase.describe("Purchase date, YYYY-MM-DD."),
  registered: a.registered.describe("First registration, on or before purchase."),
  price: a.price.describe("Purchase price in EUR excluding interest."),
  floor: a.floor.describe("Minimum residual value in EUR."),
  method: a.method,
  annualLoss: a.annualLoss.describe("EUR lost per year for linear depreciation."),
  rates: a.rates.describe(
    "Effective annual loss fractions, e.g. [0.1] for 10%. For tiers the last rate repeats.",
  ),
});
const loanFields = z.strictObject({
  principal: l.principal,
  rate: l.rate.describe("Fixed nominal annual interest as a fraction, e.g. 0.055 for 5.5%."),
  months: l.months,
  start: l.start.describe("Loan disbursement date."),
  first: l.first.describe("Date of first regular monthly installment."),
  balloon: l.balloon.describe("Additional principal due on the last payment."),
  fee: l.fee.describe("Fee already paid upfront, excluded from principal."),
});
const createAsset = assetFields.extend({
  registered: a.registered.optional(),
  floor: a.floor.default(0),
  method: a.method.default("manual"),
  annualLoss: a.annualLoss.optional(),
  rates: a.rates.optional(),
});
const createLoan = loanFields.extend({ balloon: l.balloon.default(0), fee: l.fee.default(0) });
const identity = identitySchema.shape;
const read = { readOnlyHint: true };
const destructive = { readOnlyHint: false, destructiveHint: true };
const append = { readOnlyHint: false, destructiveHint: false, idempotentHint: false };

function validateDepreciation(asset: z.infer<typeof createAsset>) {
  if (asset.method === "linear" && asset.annualLoss === undefined)
    throw new ToolError("Specify annualLoss in EUR for linear depreciation.");
  if ((asset.method === "percentage" || asset.method === "tiered") && !asset.rates)
    throw new ToolError("Specify rates as yearly loss fractions.");
  if (asset.method === "percentage" && asset.rates?.length !== 1)
    throw new ToolError("Percentage depreciation requires one rate.");
}

export function registerPersonalTools(ctx: ToolContext) {
  async function load({ id, revision }: { id: string; revision?: number }) {
    const record = await getPersonalItem(ctx.user.id, id);
    if (!record) throw new ToolError("Personal item not found");
    if (revision !== undefined && revision !== record.revision)
      throw new ToolError("Item changed. Read get_personal_item again before editing.");
    return record;
  }

  async function save(record: PersonalRecord, payload: PersonalItem) {
    const { id, revision } = record;
    unwrap(await savePersonalItem(PersonalItemSchema.parse(payload), { id, revision }));
    return { id, revision: revision + 1 };
  }

  defineTool(
    ctx,
    "list_personal_items",
    {
      title: "Personal assets and loans",
      description:
        "Current vehicle and other asset values, linked balances and standalone debts (EUR). Returns IDs and revisions for edits.",
      inputSchema: z.object({}),
      annotations: read,
    },
    async () => {
      const { summary, items } = await getPersonalOverview(ctx.user.id);
      return { summary, items };
    },
  );

  defineTool(
    ctx,
    "get_personal_item",
    {
      title: "Personal asset or loan details",
      description:
        "Get purchase and depreciation rules, dated appraisals, change since purchase, net equity, financing terms, adjustments and next payment. Debt assumes payments on time.",
      inputSchema: z.object({ id: identity.id }),
      annotations: read,
    },
    async ({ id }) => {
      const { payload, revision } = await load({ id });
      const today = todayISO();
      const { value, debt, net, schedule } = personalSnapshot(payload, today);
      const price = payload.asset?.price;
      return {
        id,
        revision,
        asOf: today,
        currency: "EUR",
        ...payload,
        value,
        debt,
        net,
        depreciation: price ? { amount: price - value, fraction: (price - value) / price } : null,
        nextPayment: schedule.find((r) => r.date > today) ?? null,
      };
    },
  );

  defineTool(
    ctx,
    "get_personal_loan_schedule",
    {
      title: "Personal loan repayment schedule",
      description:
        "Estimated fixed-rate schedule in EUR including adjustments and any final balloon. Offset is zero-based. Use nextOffset to continue.",
      inputSchema: z.object({
        id: identity.id,
        offset: z.int().min(0).default(0),
        limit: z.int().min(1).max(120).default(36),
      }),
      annotations: read,
    },
    async ({ id, offset, limit }) => {
      const { payload, revision } = await load({ id });
      if (!payload.loan) throw new ToolError("No loan attached");
      const today = todayISO();
      const { schedule, debt } = personalSnapshot(payload, today);
      const rows = schedule
        .slice(offset, offset + limit)
        .map((r) => ({
          ...r,
          principal: r.kind === "balance" ? null : Math.round((r.payment - r.interest) * 100) / 100,
          due: r.date <= today,
        }));
      return {
        id,
        revision,
        currency: "EUR",
        asOf: today,
        debt,
        totalRows: schedule.length,
        rows,
        nextOffset: offset + limit < schedule.length ? offset + limit : null,
      };
    },
  );

  defineTool(
    ctx,
    "create_personal_item",
    {
      title: "Create personal asset or loan",
      description:
        "Create a car, motorcycle or other asset with optional financing, or a standalone loan without asset. Defaults to manual valuation and registration at purchase. Optional initial appraisal. Does not move wallet cash.",
      inputSchema: z.strictObject({
        name: PersonalItemSchema.shape.name,
        asset: createAsset.optional(),
        loan: createLoan.optional(),
        valuation: valuationSchema.optional(),
      }),
      annotations: append,
    },
    async ({ name, asset, loan, valuation }) => {
      if (!asset && !loan) throw new ToolError("Specify an asset, loan or both.");
      if (valuation && !asset) throw new ToolError("Only assets can have appraisals.");
      if (asset) validateDepreciation(asset);
      const payload = PersonalItemSchema.parse({
        name,
        asset: asset
          ? {
              ...asset,
              registered: asset.registered ?? asset.purchase,
              annualLoss: asset.annualLoss ?? 0,
              rates: asset.rates ?? [0],
              valuations: valuation ? [valuation] : [],
            }
          : null,
        loan: loan ? { ...loan, events: [] } : null,
      });
      const { id } = unwrap(await savePersonalItem(payload));
      return { id, revision: 1 };
    },
  );

  defineTool(
    ctx,
    "update_personal_item",
    {
      title: "Edit a personal asset or loan",
      description:
        "Patch only supplied fields using the current revision. Preserve dated history. Set loan to complete terms to add financing, patch terms to edit, or explicitly null to remove linked financing AND its adjustments. Never use null to mark a loan paid. Record a zero balance instead.",
      inputSchema: z.strictObject({
        ...identity,
        name: PersonalItemSchema.shape.name.optional(),
        asset: assetFields.partial().optional(),
        loan: loanFields.partial().nullable().optional(),
      }),
      annotations: destructive,
    },
    async ({ id, revision, name, asset, loan }) => {
      const record = await load({ id, revision });
      const current = record.payload;
      if (
        name === undefined &&
        !Object.keys(asset ?? {}).length &&
        loan !== null &&
        !Object.keys(loan ?? {}).length
      )
        throw new ToolError("No changes supplied.");
      if (asset && !current.asset) throw new ToolError("A standalone loan has no asset.");
      if (loan === null && (!current.asset || !current.loan))
        throw new ToolError("No linked loan to remove.");
      const updatedAsset = current.asset ? { ...current.asset, ...asset } : null;
      if (asset && updatedAsset) {
        if (asset.method && asset.method !== current.asset?.method)
          validateDepreciation({
            ...updatedAsset,
            rates: asset.rates,
            annualLoss: asset.annualLoss,
          });
        else validateDepreciation(updatedAsset);
      }
      const updatedLoan =
        loan === undefined
          ? current.loan
          : loan === null
            ? null
            : current.loan
              ? { ...current.loan, ...loan }
              : { ...createLoan.parse(loan), events: [] };
      return save(record, { name: name ?? current.name, asset: updatedAsset, loan: updatedLoan });
    },
  );

  defineTool(
    ctx,
    "delete_personal_item",
    {
      title: "Delete personal asset or standalone loan",
      description:
        "Permanently delete the selected item, its financing, appraisals and adjustments. Requires current id and revision.",
      inputSchema: identitySchema.strict(),
      annotations: destructive,
    },
    async (args) => unwrap(await deletePersonalItem(args)),
  );

  defineTool(
    ctx,
    "add_personal_valuation",
    {
      title: "Add a personal asset appraisal",
      description:
        "Record one dated EUR appraisal. Never overwrites an existing appraisal. Supply revision when available.",
      inputSchema: z.strictObject({
        id: identity.id,
        revision: identity.revision.optional(),
        ...valuationSchema.shape,
      }),
      annotations: append,
    },
    async ({ id, revision, date, value }) => {
      const record = await load({ id, revision });
      const { asset } = record.payload;
      if (!asset) throw new ToolError("Personal asset not found");
      if (asset.valuations.some((v) => v.date === date))
        throw new ToolError("An appraisal already exists on this date");
      return save(record, {
        ...record.payload,
        asset: { ...asset, valuations: [...asset.valuations, { date, value }] },
      });
    },
  );

  defineTool(
    ctx,
    "delete_personal_valuation",
    {
      title: "Remove a personal asset appraisal",
      description: "Delete the appraisal for the specified date and recalculate later estimates.",
      inputSchema: z.strictObject({ ...identity, date: valuationSchema.shape.date }),
      annotations: destructive,
    },
    async ({ id, revision, date }) => {
      const record = await load({ id, revision });
      const { asset } = record.payload;
      if (!asset?.valuations.some((v) => v.date === date))
        throw new ToolError("Appraisal not found");
      return save(record, {
        ...record.payload,
        asset: { ...asset, valuations: asset.valuations.filter((v) => v.date !== date) },
      });
    },
  );

  defineTool(
    ctx,
    "add_personal_loan_event",
    {
      title: "Record an extra repayment or balance correction",
      description:
        "Apply a dated amount in EUR after the scheduled installment. shorten reduces the term, reduce lowers installments, balance sets the closing principal (0 for payoff). No wallet movement.",
      inputSchema: z.strictObject({ ...identity, ...eventSchema.shape }),
      annotations: append,
    },
    async ({ id, revision, ...event }) => {
      const record = await load({ id, revision });
      const { loan } = record.payload;
      if (!loan) throw new ToolError("No loan attached");
      if (loan.events.some((e) => e.date === event.date))
        throw new ToolError("An adjustment already exists on this date");
      if (
        event.mode !== "balance" &&
        event.amount > personalSnapshot(record.payload, event.date).debt
      )
        throw new ToolError("Repayment exceeds the outstanding principal on this date.");
      return save(record, {
        ...record.payload,
        loan: { ...loan, events: [...loan.events, event] },
      });
    },
  );

  defineTool(
    ctx,
    "delete_personal_loan_event",
    {
      title: "Delete a personal loan adjustment",
      description:
        "Remove one extra repayment or balance correction by date and recalculate the schedule.",
      inputSchema: z.strictObject({ ...identity, date: eventSchema.shape.date }),
      annotations: destructive,
    },
    async ({ id, revision, date }) => {
      const record = await load({ id, revision });
      const { loan } = record.payload;
      if (!loan?.events.some((e) => e.date === date)) throw new ToolError("Adjustment not found");
      return save(record, {
        ...record.payload,
        loan: { ...loan, events: loan.events.filter((e) => e.date !== date) },
      });
    },
  );
}
