import { describe, it, expect, vi, beforeEach } from "vitest";

const queryRaw = vi.fn();
vi.mock("@/lib/db", () => ({ db: { $queryRaw: (...args: unknown[]) => queryRaw(...args) } }));

import {
  RATE_LIMITS,
  RateLimitError,
  consumeRateLimit,
  enforceRateLimit,
  evaluateWindow,
  formatWait,
} from "./rate-limit";

const NOW = new Date("2026-12-19T10:00:00Z");
const inSeconds = (s: number) => new Date(NOW.getTime() + s * 1000);

beforeEach(() => {
  queryRaw.mockReset();
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  return () => vi.useRealTimers();
});

describe("evaluateWindow", () => {
  it("allows up to the limit", () => {
    expect(evaluateWindow({ count: 5, resetsAt: inSeconds(30) }, 5, NOW)).toEqual({
      allowed: true,
      retryAfterSec: 0,
    });
  });

  it("blocks over the limit until the window resets", () => {
    expect(evaluateWindow({ count: 6, resetsAt: inSeconds(42.2) }, 5, NOW)).toEqual({
      allowed: false,
      retryAfterSec: 43,
    });
  });

  it("never asks to wait less than a second", () => {
    expect(evaluateWindow({ count: 6, resetsAt: inSeconds(-1) }, 5, NOW).retryAfterSec).toBe(1);
  });
});

describe("consumeRateLimit", () => {
  it("counts per rule and subject", async () => {
    queryRaw.mockResolvedValue([{ count: 1, resetsAt: inSeconds(60) }]);
    await expect(consumeRateLimit("mcp", "user-a")).resolves.toEqual({ allowed: true, retryAfterSec: 0 });
    // Tagged template: the first argument holds the SQL, the rest the values.
    expect(queryRaw.mock.calls[0]).toContain("mcp:user-a");
    expect(queryRaw.mock.calls[0]).toContain(RATE_LIMITS.mcp.windowSec);
  });

  it("blocks when the returned count is over the rule's limit", async () => {
    queryRaw.mockResolvedValue([
      { count: RATE_LIMITS.backupImport.limit + 1, resetsAt: inSeconds(120) },
    ]);
    await expect(consumeRateLimit("backupImport", "user-a")).resolves.toEqual({
      allowed: false,
      retryAfterSec: 120,
    });
  });

  it("fails open when the database call fails", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    queryRaw.mockRejectedValue(new Error("connection lost"));
    await expect(consumeRateLimit("mcp", "user-a")).resolves.toEqual({ allowed: true, retryAfterSec: 0 });
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });
});

describe("enforceRateLimit", () => {
  it("throws RateLimitError with the wait over the limit", async () => {
    queryRaw.mockResolvedValue([
      { count: RATE_LIMITS.priceRefresh.limit + 1, resetsAt: inSeconds(150) },
    ]);
    const promise = enforceRateLimit("priceRefresh", "user-a");
    await expect(promise).rejects.toBeInstanceOf(RateLimitError);
    await expect(promise).rejects.toThrow("Try again in 3 minutes");
  });
});

describe("formatWait", () => {
  it("uses seconds under a minute and rounds minutes up", () => {
    expect(formatWait(1)).toBe("1 second");
    expect(formatWait(45)).toBe("45 seconds");
    expect(formatWait(61)).toBe("2 minutes");
  });
});
