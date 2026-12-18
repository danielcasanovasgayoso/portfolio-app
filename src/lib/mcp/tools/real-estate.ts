// Real-estate domain: properties, valuations, mortgages.

import { z } from "zod";
import {
  getProperties,
  getPropertyDetail,
  getRealEstateSummary,
} from "@/services/real-estate.service";
import {
  addPartialAmortization,
  addValuation,
  deletePartialAmortization,
  deleteValuation,
} from "@/actions/real-estate";
import { AmortizationModeEnum } from "@/lib/validators";
import { ToolError, dayString, defineTool, unwrap, type ToolContext } from "../define-tool";

const PROPERTY_ID_DESCRIPTION = "Property id, from list_properties.";

export function registerRealEstateTools(ctx: ToolContext) {
  const userId = ctx.user.id;

  defineTool(
    ctx,
    "list_properties",
    {
      title: "Properties",
      description:
        "Real-estate summary (market value, mortgage balance, equity and the " +
        "user's share of it) and every property with its figures. Rates are fractions.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
    },
    async () => {
      const [summary, properties] = await Promise.all([
        getRealEstateSummary(userId),
        getProperties(userId),
      ]);
      return { summary, properties };
    }
  );

  defineTool(
    ctx,
    "get_property",
    {
      title: "Property detail",
      description:
        "One property: acquisition cost, owners and their split, valuations, " +
        "mortgage terms, partial amortizations, mortgage summary and the " +
        "amortization schedule (upcoming payments by default).",
      inputSchema: z.object({
        property_id: z.string().describe(PROPERTY_ID_DESCRIPTION),
        schedule: z
          .enum(["none", "upcoming", "full"])
          .default("upcoming")
          .describe("upcoming = the next 12 pending payments."),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ property_id, schedule }) => {
      const detail = await getPropertyDetail(userId, property_id);
      if (!detail) throw new ToolError("Property not found");
      const { schedule: rows, ...rest } = detail;
      return {
        ...rest,
        schedule:
          schedule === "none"
            ? undefined
            : schedule === "full"
              ? rows
              : rows.filter((r) => r.status === "PENDING").slice(0, 12),
      };
    }
  );

  defineTool(
    ctx,
    "add_property_valuation",
    {
      title: "Add property valuation",
      description:
        "Records the market value of a property on a date. A valuation on the " +
        "same date is replaced.",
      inputSchema: z.object({
        property_id: z.string().describe(PROPERTY_ID_DESCRIPTION),
        date: dayString,
        value: z.number().nonnegative(),
        note: z.string().max(200).optional(),
      }),
      annotations: { idempotentHint: true },
    },
    async ({ property_id, date, value, note }) =>
      unwrap(await addValuation(property_id, { date, value, note }))
  );

  defineTool(
    ctx,
    "delete_property_valuation",
    {
      title: "Delete property valuation",
      description: "Deletes a property valuation permanently.",
      inputSchema: z.object({
        valuation_id: z.string().describe("Valuation id, from get_property."),
      }),
      annotations: { destructiveHint: true, idempotentHint: true },
    },
    async ({ valuation_id }) => unwrap(await deleteValuation(valuation_id))
  );

  defineTool(
    ctx,
    "add_partial_amortization",
    {
      title: "Add partial mortgage repayment",
      description:
        "Records an early (partial) repayment of a property's mortgage, which " +
        "either shortens the term or lowers the installment.",
      inputSchema: z.object({
        property_id: z.string().describe(PROPERTY_ID_DESCRIPTION),
        date: dayString,
        amount: z.number().positive(),
        mode: AmortizationModeEnum.default("REDUCE_TERM"),
      }),
    },
    async ({ property_id, date, amount, mode }) =>
      unwrap(await addPartialAmortization(property_id, { date, amount, mode }))
  );

  defineTool(
    ctx,
    "delete_partial_amortization",
    {
      title: "Delete partial mortgage repayment",
      description: "Deletes a partial mortgage repayment permanently.",
      inputSchema: z.object({
        amortization_id: z.string().describe("Partial amortization id, from get_property."),
      }),
      annotations: { destructiveHint: true, idempotentHint: true },
    },
    async ({ amortization_id }) => unwrap(await deletePartialAmortization(amortization_id))
  );
}
