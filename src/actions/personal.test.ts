import { beforeEach, describe, expect, it, vi } from "vitest";
import { savePersonalItem, deletePersonalItem } from "./personal";
import { scopedDb } from "@/lib/scoped-db";
import { revalidatePath } from "next/cache";

const model = vi.hoisted(() => ({ create: vi.fn(), updateMany: vi.fn(), deleteMany: vi.fn() }));
vi.mock("@/lib/scoped-db", () => ({ scopedDb: vi.fn(() => ({ personalItem: model })) }));
vi.mock("@/lib/auth", () => ({ getUserId: async () => "user-a" }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const identity = { id: "c04e7751-40c3-4679-8ee8-c7275c9049eb", revision: 3 };
const input = {
  name: "Loan",
  asset: null,
  loan: {
    principal: 12000,
    rate: 0.05,
    months: 36,
    start: "2021-01-01",
    first: "2021-02-01",
    balloon: 3000,
    fee: 0,
    events: [],
  },
};

describe("personal item actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  it("uses the current user, strips extraneous keys and refreshes net worth", async () => {
    model.create.mockResolvedValue(identity);
    const spoofed = { ...input, userId: "user-b", net: 123 };
    expect(await savePersonalItem(spoofed)).toMatchObject({ success: true });
    expect(scopedDb).toHaveBeenCalledWith("user-a");
    expect(model.create).toHaveBeenCalledWith({ data: { userId: "user-a", payload: input } });
    expect(revalidatePath).toHaveBeenCalledWith("/summary");
  });
  it("fails closed on stale or foreign keys", async () => {
    model.updateMany.mockResolvedValue({ count: 0 });
    model.deleteMany.mockResolvedValue({ count: 0 });
    expect(await savePersonalItem(input, identity)).toMatchObject({
      success: false,
      code: "NOT_FOUND",
    });
    expect(model.updateMany).toHaveBeenCalledWith({
      where: identity,
      data: { payload: input, revision: { increment: 1 } },
    });
    expect(await deletePersonalItem(identity)).toMatchObject({ success: false, code: "NOT_FOUND" });
    expect(model.deleteMany).toHaveBeenCalledWith({ where: identity });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
  it("rejects malformed inputs before any writes", async () => {
    expect(await savePersonalItem({ ...input, loan: null })).toMatchObject({
      success: false,
      code: "VALIDATION_ERROR",
    });
    expect(model.create).not.toHaveBeenCalled();
  });
});
