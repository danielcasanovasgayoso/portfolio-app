// Backup round trip: what exportPortfolioData writes, importPortfolioData must
// restore unchanged. Runs the real server actions against a small in-memory
// stand-in for the Prisma models they touch.

import { describe, it, expect, vi, beforeEach } from "vitest";

type Row = Record<string, unknown> & { id: string };

const state = vi.hoisted(() => ({
  currentUser: "user-a",
  tables: {} as Record<string, Row[]>,
  nextId: 1,
}));

function resetTables() {
  state.tables = {
    asset: [],
    transaction: [],
    cashMovement: [],
    property: [],
    personalItem: [],
    propertyOwner: [],
    propertyValuation: [],
    mortgage: [],
    partialAmortization: [],
  };
  state.nextId = 1;
}

function insert(table: string, data: Record<string, unknown>): Row {
  const row = { id: `${table}-${state.nextId++}`, ...data } as Row;
  state.tables[table].push(row);
  return row;
}

type OrderBy = Record<string, "asc" | "desc"> | undefined;

function sortRows(rows: Row[], orderBy: OrderBy): Row[] {
  if (!orderBy) return [...rows];
  const [[key, dir]] = Object.entries(orderBy);
  const sign = dir === "desc" ? -1 : 1;
  return [...rows].sort((a, b) => {
    const x = a[key] as string | number | Date;
    const y = b[key] as string | number | Date;
    return x < y ? -sign : x > y ? sign : 0;
  });
}

function project(row: Row, select: Record<string, boolean> | undefined): Row {
  if (!select) return row;
  return Object.fromEntries(
    Object.keys(select).filter((k) => select[k]).map((k) => [k, row[k]])
  ) as Row;
}

/** Nested create of a property, with owners, valuations and mortgage. */
function createProperty(data: Record<string, unknown>): Row {
  const { owners, valuations, mortgage, ...fields } = data as {
    owners?: { create: Record<string, unknown>[] };
    valuations?: { create: Record<string, unknown>[] };
    mortgage?: { create: Record<string, unknown> };
  } & Record<string, unknown>;
  const property = insert("property", fields);
  for (const o of owners?.create ?? []) insert("propertyOwner", { ...o, propertyId: property.id });
  for (const v of valuations?.create ?? []) insert("propertyValuation", { ...v, propertyId: property.id });
  if (mortgage) {
    const { partialAmortizations, ...m } = mortgage.create as {
      partialAmortizations?: { create: Record<string, unknown>[] };
    } & Record<string, unknown>;
    const mortgageRow = insert("mortgage", { ...m, propertyId: property.id });
    for (const a of partialAmortizations?.create ?? []) {
      insert("partialAmortization", { ...a, mortgageId: mortgageRow.id });
    }
  }
  return property;
}

function client(userId?: string) {
  const mine = (table: string) =>
    state.tables[table].filter((r) => !userId || r.userId === userId);

  const simpleModel = (table: string) => ({
    findMany: async (args: { orderBy?: OrderBy; select?: Record<string, boolean> } = {}) =>
      sortRows(mine(table), args.orderBy).map((r) => project(r, args.select)),
    create: async ({ data }: { data: Record<string, unknown> }) =>
      insert(table, { userId, ...data }),
  });

  return {
    personalItem: {
      ...simpleModel("personalItem"),
      createMany: async ({ data }: { data: Row[] }) => {
        let count = 0;
        for (const row of data) {
          if (mine("personalItem").some((x) => x.id === row.id)) continue;
          insert("personalItem", row);
          count++;
        }
        return { count };
      },
    },
    asset: simpleModel("asset"),
    cashMovement: simpleModel("cashMovement"),
    transaction: {
      ...simpleModel("transaction"),
      findMany: async (
        args: {
          orderBy?: OrderBy;
          select?: Record<string, boolean>;
          include?: { asset?: unknown };
        } = {}
      ) =>
        sortRows(mine("transaction"), args.orderBy).map((t) => {
          const row = project(t, args.select);
          if (args.include?.asset) {
            row.asset = state.tables.asset.find((a) => a.id === t.assetId);
          }
          return row;
        }),
    },
    property: {
      findMany: async (args: { orderBy?: OrderBy; select?: Record<string, boolean> } = {}) =>
        sortRows(mine("property"), args.orderBy).map((p) => {
          if (args.select) return project(p, args.select);
          const mortgage = state.tables.mortgage.find((m) => m.propertyId === p.id);
          return {
            ...p,
            owners: state.tables.propertyOwner.filter((o) => o.propertyId === p.id),
            valuations: sortRows(
              state.tables.propertyValuation.filter((v) => v.propertyId === p.id),
              { date: "asc" }
            ),
            mortgage: mortgage
              ? {
                  ...mortgage,
                  partialAmortizations: sortRows(
                    state.tables.partialAmortization.filter((a) => a.mortgageId === mortgage.id),
                    { date: "asc" }
                  ),
                }
              : null,
          };
        }),
      create: async ({ data }: { data: Record<string, unknown> }) => createProperty(data),
    },
  };
}

vi.mock("@/lib/db", () => ({ db: client() }));
vi.mock("@/lib/scoped-db", () => ({ scopedDb: (userId: string) => client(userId) }));
vi.mock("@/lib/auth", () => ({ getUserId: async () => state.currentUser }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/i18n/locale", () => ({ setUserLocale: async () => {} }));
vi.mock("@/services/holdings.service", () => ({
  recalculateHoldings: async () => {},
}));

const { exportPortfolioData, importPortfolioData } = await import("./settings");

const d = (s: string) => new Date(`${s}T00:00:00.000Z`);

/** A user with something in every domain, including optional fields. */
function seedUserA() {
  const userId = "user-a";
  insert("personalItem", {
    userId, id: "c04e7751-40c3-4679-8ee8-c7275c9049eb",
    payload: {
      name: "Car",
      asset: { type: "car", price: 25000, purchase: "2020-01-01", registered: "2019-01-01",
        method: "tiered", rates: [0.2, 0.1], floor: 1000, annualLoss: 0,
        valuations: [{ date: "2021-01-01", value: 19000 }] },
      loan: { principal: 15000, months: 60, start: "2020-01-01", first: "2020-02-01",
        balloon: 2000, rate: 0.04, fee: 100, events: [{ date: "2022-01-01", amount: 1000, mode: "shorten" }] },
    },
  });
  const fund = insert("asset", {
    userId,
    isin: "IE00TEST0002",
    ticker: "0P0000TEST.F",
    name: "Test Global Stock EUR",
    category: "FUND",
    currency: "EUR",
    manualPricing: false,
  });
  const pension = insert("asset", {
    userId,
    isin: "MANUAL-00000000-0000-0000-0000-000000000001",
    ticker: null,
    name: "Test Pension Plan",
    category: "PENSION",
    currency: "EUR",
    manualPricing: true,
  });
  const tx = (assetId: string, date: string, type: string, shares: number, pricePerShare: number | null, totalAmount: number, fees: number, gmailMessageId: string | null = null) =>
    insert("transaction", { userId, assetId, date: d(date), type, shares, pricePerShare, totalAmount, fees, gmailMessageId });
  tx(fund.id, "2025-01-10", "BUY", 10.12345678, 49.4, 500, 0, "gmail-1");
  tx(fund.id, "2025-01-10", "BUY", 10.12345678, 49.4, 500, 0, "gmail-2"); // same-day twin
  tx(fund.id, "2025-06-01", "SELL", 2.5, 60.1, 150.25, 0.5);
  tx(fund.id, "2025-07-01", "DIVIDEND", 0, null, 12.34, 0);
  tx(pension.id, "2025-03-06", "BUY", 28.25, 21.239, 600, 0);

  insert("cashMovement", { userId, date: d("2025-01-01"), type: "DEPOSIT", amount: 2000, note: "Salary" });
  insert("cashMovement", { userId, date: d("2025-02-01"), type: "WITHDRAWAL", amount: 150.5, note: null });

  createProperty({
    userId,
    name: "Test Flat",
    purchaseDate: d("2020-05-15"),
    currency: "EUR",
    purchasePrice: 200000,
    vatRate: 0.1,
    transferTaxRate: 0.015,
    purchaseCosts: 3500,
    owners: {
      create: [
        { userId, name: "Owner One", sharePct: 50, isSelf: true },
        { userId, name: "Owner Two", sharePct: 50, isSelf: false },
      ],
    },
    valuations: {
      create: [
        { userId, date: d("2022-01-01"), value: 230000, note: "Appraisal" },
        { userId, date: d("2024-01-01"), value: 250000, note: null },
      ],
    },
    mortgage: {
      create: {
        userId,
        loanAmount: 160000,
        downPayment: 40000,
        termMonths: 360,
        annualInterestRate: 0.0185,
        type: "FIXED",
        startDate: d("2020-07-01"),
        initialInterestAmount: 123.45,
        initialInterestDate: d("2020-06-01"),
        partialAmortizations: {
          create: [{ userId, date: d("2023-03-01"), amount: 10000, mode: "REDUCE_INSTALLMENT" }],
        },
      },
    },
  });
  createProperty({
    userId,
    name: "Test Parking",
    purchaseDate: d("2021-09-01"),
    currency: "EUR",
    purchasePrice: 15000,
    vatRate: 0.21,
    transferTaxRate: 0,
    purchaseCosts: 0,
    owners: { create: [{ userId, name: "Owner One", sharePct: 100, isSelf: true }] },
  });
}

async function exportAs(userId: string): Promise<Record<string, unknown>> {
  state.currentUser = userId;
  const result = await exportPortfolioData();
  expect(result.success).toBe(true);
  return JSON.parse(result.data!);
}

/** Export payload without its timestamp, arrays sorted, for comparison. */
function canonical(data: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (k === "exportedAt") continue;
    out[k] = Array.isArray(v)
      ? [...v].map((x) => JSON.stringify(x)).sort()
      : v;
  }
  return out;
}

describe("backup export → import round trip", () => {
  beforeEach(() => {
    resetTables();
    seedUserA();
  });

  it("restores every domain into an empty account exactly as exported", async () => {
    const original = await exportAs("user-a");

    state.currentUser = "user-b";
    const result = await importPortfolioData(JSON.stringify(original));
    expect(result).toMatchObject({
      success: true,
      data: {
        assetsImported: 2,
        transactionsImported: 5,
        cashMovementsImported: 2,
        propertiesImported: 2,
        personalImported: 1,
        assetsSkipped: 0,
        transactionsSkipped: 0,
        cashMovementsSkipped: 0,
        propertiesSkipped: 0,
      },
    });

    const restored = await exportAs("user-b");
    expect(canonical(restored)).toEqual(canonical(original));
  });

  it("accepts backups predating personal items", async () => {
    const original = await exportAs("user-a");
    delete original.personalItems;
    state.currentUser = "user-b";
    expect(await importPortfolioData(JSON.stringify(original))).toMatchObject({
      success: true, data: { personalImported: 0, propertiesImported: 2 },
    });
    expect((await exportAs("user-b")).personalItems).toEqual([]);
  });

  it("keeps Gmail message ids so a later Gmail import does not duplicate", async () => {
    const original = await exportAs("user-a");
    const ids = (original.transactions as { gmailMessageId?: string }[])
      .map((t) => t.gmailMessageId)
      .filter(Boolean)
      .sort();
    expect(ids).toEqual(["gmail-1", "gmail-2"]);
  });

  it("is idempotent: importing the same backup twice adds nothing the second time", async () => {
    const original = JSON.stringify(await exportAs("user-a"));
    state.currentUser = "user-b";
    await importPortfolioData(original);
    const again = await importPortfolioData(original);

    expect(again).toMatchObject({
      success: true,
      data: {
        assetsImported: 0,
        transactionsImported: 0,
        cashMovementsImported: 0,
        propertiesImported: 0,
        assetsSkipped: 2,
        transactionsSkipped: 5,
        cashMovementsSkipped: 2,
        propertiesSkipped: 2,
        personalSkipped: 1,
      },
    });
    const restored = await exportAs("user-b");
    expect(canonical(restored)).toEqual(canonical(JSON.parse(original)));
  });

  it("matches backups without Gmail ids by content, keeping identical twins", async () => {
    const original = await exportAs("user-a");
    const legacy = {
      ...original,
      transactions: [
        ...(original.transactions as Record<string, unknown>[]).map((t) => {
          const copy = { ...t };
          delete copy.gmailMessageId;
          return copy;
        }),
        // A second, identical dividend: a real twin, not a duplicate.
        (original.transactions as Record<string, unknown>[]).find((t) => t.type === "DIVIDEND"),
      ],
    };

    // Into the account that already holds the Gmail-imported originals.
    const result = await importPortfolioData(JSON.stringify(legacy));
    expect(result.data).toMatchObject({ transactionsImported: 1, transactionsSkipped: 5 });

    // Into an empty account, then again: twins restore as two rows, once.
    state.currentUser = "user-b";
    expect((await importPortfolioData(JSON.stringify(legacy))).data).toMatchObject({
      transactionsImported: 6,
      transactionsSkipped: 0,
    });
    expect((await importPortfolioData(JSON.stringify(legacy))).data).toMatchObject({
      transactionsImported: 0,
      transactionsSkipped: 6,
    });
  });

  it("rejects malformed backups without writing anything", async () => {
    state.currentUser = "user-b";
    expect(await importPortfolioData("not json")).toMatchObject({
      success: false,
      code: "INVALID_JSON",
    });
    const bad = await importPortfolioData(JSON.stringify({ assets: [{ isin: "" }], transactions: [] }));
    expect(bad.success).toBe(false);
    expect(bad.error).toContain("assets.0");
    expect(state.tables.asset.filter((a) => a.userId === "user-b")).toEqual([]);
  });
});
