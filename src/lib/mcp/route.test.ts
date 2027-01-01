// End-to-end through the /api/mcp route handler: authentication, MCP
// protocol handling, and that tools run as the authenticated user. Data
// access is mocked; the tools' own logic and the server actions' auth path
// are real.

import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/mcp/auth", () => ({ authenticateMcpRequest: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("@/lib/scoped-db", () => ({ scopedDb: vi.fn() }));
vi.mock("@/lib/rate-limit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/rate-limit")>()),
  consumeRateLimit: vi.fn(),
  enforceRateLimit: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/services/dashboard.service");
vi.mock("@/services/settings.service");
vi.mock("@/services/wallet.service");
vi.mock("@/services/portfolio.service");
vi.mock("@/services/price.service");
vi.mock("@/services/real-estate.service");
vi.mock("@/actions/transactions");
vi.mock("@/actions/assets");
vi.mock("@/actions/real-estate");
vi.mock("@/actions/import");
vi.mock("@/actions/wallet", async () => {
  // Real auth lookup inside the action: proves the tool runs as the token's user.
  const { getUserId } = await import("@/lib/auth");
  return {
    createCashMovement: vi.fn(),
    updateCashMovement: vi.fn(),
    deleteCashMovement: vi.fn(async (id: string) => {
      const userId = await getUserId();
      return id === "missing"
        ? { success: false, error: "Movement not found" }
        : { success: true, data: { id, deletedBy: userId } };
    }),
  };
});

import { getDashboardData } from "@/services/dashboard.service";
import { POST } from "@/app/api/mcp/route";
import { authenticateMcpRequest } from "@/lib/mcp/auth";
import { consumeRateLimit, enforceRateLimit, RateLimitError } from "@/lib/rate-limit";
import { refreshAllPrices } from "@/services/price.service";
import { getCashMovements, getWalletSummary } from "@/services/wallet.service";
import { NextRequest } from "next/server";

const PROTOCOL = "2025-06-18";

function rpc(method: string, params?: unknown, token = "pmcp_test") {
  return new NextRequest("https://app.example/api/mcp", {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": PROTOCOL,
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
}

async function readMessage(response: Response) {
  const text = await response.text();
  const data = text.startsWith("{")
    ? text
    : text
        .split("\n")
        .filter((l) => l.startsWith("data: "))
        .map((l) => l.slice(6))
        .join("");
  return JSON.parse(data);
}

async function callTool(name: string, args: Record<string, unknown> = {}) {
  const response = await POST(rpc("tools/call", { name, arguments: args }));
  expect(response.status).toBe(200);
  const message = await readMessage(response);
  const result = message.result as { content: { text: string }[]; isError?: boolean };
  return { isError: !!result.isError, text: result.content[0].text };
}

beforeEach(() => {
  vi.mocked(consumeRateLimit).mockResolvedValue({ allowed: true, retryAfterSec: 0 });
  vi.mocked(enforceRateLimit).mockResolvedValue(undefined);
  vi.mocked(authenticateMcpRequest).mockResolvedValue({
    userId: "user-a",
    email: null,
    via: "token",
    clientId: "tok-1",
  });
});

describe("/api/mcp authentication", () => {
  it("answers 401 with the OAuth discovery challenge when the token is invalid", async () => {
    vi.mocked(authenticateMcpRequest).mockResolvedValue(null);
    const response = await POST(rpc("tools/list"));
    expect(response.status).toBe(401);
    expect(response.headers.get("www-authenticate")).toBe(
      'Bearer resource_metadata="https://app.example/.well-known/oauth-protected-resource/api/mcp", ' +
        'error="invalid_token", error_description="The access token is not valid"'
    );
  });
});

describe("/api/mcp rate limiting", () => {
  it("counts requests per authenticated user", async () => {
    await POST(rpc("tools/list"));
    expect(consumeRateLimit).toHaveBeenCalledWith("mcp", "user-a");
  });

  it("answers 429 with Retry-After over the limit", async () => {
    vi.mocked(consumeRateLimit).mockResolvedValue({ allowed: false, retryAfterSec: 42 });
    const response = await POST(rpc("tools/list"));
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("42");
    const body = await response.json();
    expect(body.error.message).toContain("42 seconds");
  });

  it("does not count requests that fail authentication", async () => {
    vi.mocked(authenticateMcpRequest).mockResolvedValue(null);
    await POST(rpc("tools/list"));
    expect(consumeRateLimit).not.toHaveBeenCalled();
  });

  it("limits full price refreshes and reports it as a tool error", async () => {
    vi.mocked(enforceRateLimit).mockRejectedValue(new RateLimitError(300));
    const result = await callTool("refresh_prices", {});
    expect(enforceRateLimit).toHaveBeenCalledWith("priceRefresh", "user-a");
    expect(refreshAllPrices).not.toHaveBeenCalled();
    expect(result).toEqual({ isError: true, text: "Too many requests. Try again in 5 minutes." });
  });
});

describe("/api/mcp tools", () => {
  it("lists the portfolio tools with read-only hints on reads", async () => {
    const message = await readMessage(await POST(rpc("tools/list")));
    const tools = message.result.tools as { name: string; annotations?: { readOnlyHint?: boolean } }[];
    const names = tools.map((t) => t.name);

    expect(names).toEqual(
      expect.arrayContaining([
        "get_net_worth",
        "get_wallet",
        "add_cash_movement",
        "list_holdings",
        "list_transactions",
        "add_transaction",
        "get_performance",
        "refresh_prices",
        "list_properties",
        "list_personal_items",
        "add_personal_valuation",
        "add_property_valuation",
        "fetch_gmail_import",
        "confirm_gmail_import",
      ])
    );
    const readOnly = new Set(tools.filter((t) => t.annotations?.readOnlyHint).map((t) => t.name));
    expect(readOnly.has("get_wallet")).toBe(true);
    expect(readOnly.has("add_transaction")).toBe(false);
    expect(readOnly.has("delete_transaction")).toBe(false);
  });

  it("filters personal debt separately from real estate and counts it once", async () => {
    vi.mocked(getDashboardData).mockResolvedValue({
      netWorth: 150, isEmpty: false,
      wallet: { balance: 0, movementsCount: 0 },
      investments: { marketValue: 0, gainLoss: 0, gainLossPercent: 0, holdingsCount: 0 },
      realEstate: { userEquity: 200, userGain: 0, userGainPercent: 0, propertiesCount: 1 },
      personal: { value: 100, debt: 150, net: -50, count: 1 },
      histories: {
        wallet: [], investments: [], realEstate: [{ date: "2020-01-01", close: 200 }],
        personal: [{ date: "2020-01-01", close: -50 }],
      },
    });
    const filtered = await callTool("get_net_worth", { domains: ["personal", "personal"], history: "daily" });
    expect(JSON.parse(filtered.text)).toMatchObject({
      netWorth: -50, history: [{ date: "2020-01-01", value: -50 }],
    });
    const all = await callTool("get_net_worth");
    expect(JSON.parse(all.text).netWorth).toBe(150);
  });

  it("reads data for the authenticated user", async () => {
    vi.mocked(getWalletSummary).mockResolvedValue({
      balance: 150,
      totalDeposits: 200,
      totalWithdrawals: 50,
      movementsCount: 2,
      scheduledAmount: 0,
      lastMovementDate: "2026-02-01",
    });
    vi.mocked(getCashMovements).mockResolvedValue([
      { id: "m2", type: "WITHDRAWAL", date: "2026-02-01T00:00:00.000Z", amount: 50, note: null, createdAt: "", isScheduled: false },
      { id: "m1", type: "DEPOSIT", date: "2026-01-01T00:00:00.000Z", amount: 200, note: "x", createdAt: "", isScheduled: false },
    ]);

    const { isError, text } = await callTool("get_wallet", { from: "2026-01-15" });

    expect(isError).toBe(false);
    expect(getWalletSummary).toHaveBeenCalledWith("user-a");
    const data = JSON.parse(text);
    expect(data.summary.balance).toBe(150);
    expect(data.movements).toEqual([
      { id: "m2", date: "2026-02-01", type: "WITHDRAWAL", amount: 50, note: null, scheduled: false },
    ]);
  });

  it("runs server actions as the token's user", async () => {
    const { isError, text } = await callTool("delete_cash_movement", { id: "m1" });
    expect(isError).toBe(false);
    expect(JSON.parse(text)).toEqual({ id: "m1", deletedBy: "user-a" });
  });

  it("hides internal error details from the client", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(getWalletSummary).mockRejectedValue(
      new Error('Invalid `prisma.cashMovement.findMany()` invocation: column "userId" does not exist')
    );

    const result = await callTool("get_wallet", {});

    expect(result).toEqual({ isError: true, text: "get_wallet failed because of an internal error." });
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it("returns failed actions and invalid input as tool errors", async () => {
    expect(await callTool("delete_cash_movement", { id: "missing" })).toEqual({
      isError: true,
      text: "Movement not found",
    });

    const invalid = await callTool("add_cash_movement", { type: "DEPOSIT", date: "18/12/2026", amount: 5 });
    expect(invalid.isError).toBe(true);
    expect(invalid.text).toContain("YYYY-MM-DD");
  });
});
