import { scopedDb } from "@/lib/scoped-db";
import { PersonalItemSchema, todayISO } from "@/lib/personal";
import { personalSummary } from "./personal.calc";

export async function getPersonalItems(userId: string) {
  const records = await scopedDb(userId).personalItem.findMany({
    select: { id: true, revision: true, payload: true },
    orderBy: { id: "asc" },
  });
  return records.map((r) => ({ ...r, payload: PersonalItemSchema.parse(r.payload) }));
}

export async function getPersonalItem(userId: string, id: string) {
  const row = await scopedDb(userId).personalItem.findFirst({
    where: { id },
    select: { id: true, revision: true, payload: true },
  });
  return row && { ...row, payload: PersonalItemSchema.parse(row.payload) };
}

export async function getPersonalOverview(userId: string) {
  const items = await getPersonalItems(userId);
  const { summary, history, snapshots } = personalSummary(
    items.map((x) => x.payload),
    todayISO(),
  );
  return {
    summary,
    history,
    items: items.map(({ id, payload }, i) => {
      const { value, debt, net } = snapshots[i];
      return {
        id,
        name: payload.name,
        type: payload.asset?.type ?? ("loan" as const),
        value,
        debt,
        net,
        financed: !!payload.loan,
      };
    }),
  };
}
