import { z } from "zod";
import { getPersonalItem, getPersonalOverview } from "@/services/personal.service";
import { savePersonalItem } from "@/actions/personal";
import { valuationSchema } from "@/lib/personal";
import { defineTool, ToolError, unwrap, type ToolContext } from "../define-tool";

export function registerPersonalTools(ctx: ToolContext) {
  defineTool(
    ctx,
    "list_personal_items",
    {
      title: "Personal assets and loans",
      description:
        "Current vehicle and other asset values, linked balances and standalone debts (EUR).",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
    },
    async () => {
      const { summary, items } = await getPersonalOverview(ctx.user.id);
      return { summary, items };
    },
  );
  defineTool(
    ctx,
    "add_personal_valuation",
    {
      title: "Add a personal asset appraisal",
      description:
        "Record one dated EUR appraisal for an existing personal asset from list_personal_items. Will not overwrite another appraisal.",
      inputSchema: z.object({ id: z.uuid(), date: z.iso.date(), value: z.number().min(0) }),
      annotations: { destructiveHint: false },
    },
    async ({ id, date, value }) => {
      const record = await getPersonalItem(ctx.user.id, id);
      if (!record?.payload.asset) throw new ToolError("Personal asset not found");
      const asset = record.payload.asset;
      if (asset.valuations.some((v) => v.date === date))
        throw new ToolError("An appraisal already exists on this date");
      asset.valuations.push(valuationSchema.parse({ date, value }));
      return unwrap(await savePersonalItem(record.payload, { id, revision: record.revision }));
    },
  );
}
