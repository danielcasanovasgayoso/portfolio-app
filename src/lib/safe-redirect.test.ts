import { describe, it, expect } from "vitest";
import { safeNextPath } from "./safe-redirect";

describe("safeNextPath", () => {
  it("keeps same-origin paths with their query", () => {
    expect(safeNextPath("/oauth/consent?authorization_id=abc", "/")).toBe(
      "/oauth/consent?authorization_id=abc"
    );
  });

  it.each([null, undefined, "", "https://evil.com", "//evil.com", "/\\evil.com", "javascript:alert(1)"])(
    "falls back for %s",
    (value) => {
      expect(safeNextPath(value, "/investments")).toBe("/investments");
    }
  );
});
