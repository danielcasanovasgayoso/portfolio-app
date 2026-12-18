import { describe, it, expect } from "vitest";
import { isAuthorizedCronRequest } from "./cron-auth";

describe("isAuthorizedCronRequest", () => {
  it("accepts the exact bearer secret", () => {
    expect(isAuthorizedCronRequest("Bearer s3cret", "s3cret")).toBe(true);
  });

  it.each([null, "", "s3cret", "Bearer s3cre", "Bearer s3cret ", "bearer s3cret", "Bearer other"])(
    "rejects %j",
    (header) => {
      expect(isAuthorizedCronRequest(header, "s3cret")).toBe(false);
    }
  );

  it("fails closed without a configured secret", () => {
    expect(isAuthorizedCronRequest("Bearer ", undefined)).toBe(false);
    expect(isAuthorizedCronRequest("Bearer ", "")).toBe(false);
  });
});
