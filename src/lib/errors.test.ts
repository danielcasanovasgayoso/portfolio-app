import { describe, it, expect, vi } from "vitest";
import { z } from "zod";
import {
  AppError,
  NotFoundError,
  PriceServiceError,
  UnauthorizedError,
  clientErrorMessage,
} from "./errors";
import { withAction } from "./action-utils";

describe("clientErrorMessage", () => {
  it("keeps messages written for people", () => {
    expect(clientErrorMessage(new NotFoundError("Property not found"), "x")).toBe("Property not found");
    expect(clientErrorMessage(new UnauthorizedError(), "x")).toBe("Not authenticated");
    expect(clientErrorMessage(new PriceServiceError("EODHD API error: 404 Not Found"), "x")).toBe(
      "EODHD API error: 404 Not Found"
    );
    expect(clientErrorMessage(new AppError("Custom", "IMPORT_ERROR"), "x")).toBe("Custom");
  });

  it("formats the first validation issue", () => {
    const result = z.object({ amount: z.number().positive() }).safeParse({ amount: -1 });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(clientErrorMessage(result.error, "x")).toMatch(/^amount: /);
    }
  });

  it("hides internal errors behind the fallback", () => {
    const internal = [
      new Error('Invalid `prisma.transaction.create()` invocation: relation "Transaction" column "userId"'),
      new Error("Token refresh failed (400): { \"error\": \"invalid_grant\" }"),
      new TypeError("Cannot read properties of undefined"),
      "raw string",
      null,
    ];
    for (const error of internal) {
      expect(clientErrorMessage(error, "Failed to save")).toBe("Failed to save");
    }
  });
});

describe("withAction", () => {
  it("returns the fallback for unexpected errors and logs the original", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const action = withAction(async () => {
      throw new Error("duplicate key value violates unique constraint \"Asset_userId_isin_key\"");
    }, "Could not save the asset");

    await expect(action()).resolves.toEqual({ success: false, error: "Could not save the asset" });
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it("passes AppError messages and codes through", async () => {
    const action = withAction(async () => {
      throw new NotFoundError("Asset not found");
    });
    await expect(action()).resolves.toEqual({ success: false, error: "Asset not found", code: "NOT_FOUND" });
  });
});
