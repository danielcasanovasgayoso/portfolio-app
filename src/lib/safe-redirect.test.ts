import { describe, it, expect } from "vitest";
import { safeNextPath } from "./safe-redirect";

const BASE = "https://app.example";

describe("safeNextPath", () => {
  it("keeps same-origin paths with their query", () => {
    expect(safeNextPath("/oauth/consent?authorization_id=abc", "/")).toBe(
      "/oauth/consent?authorization_id=abc"
    );
  });

  it.each(["/settings", "/investments/assets/abc123", "/summary?tab=1#top", "/%2F/evil.com"])(
    "keeps %j on the same origin",
    (value) => {
      const result = safeNextPath(value, "/investments");
      expect(result).toBe(value);
      expect(new URL(result, BASE).origin).toBe(BASE);
    }
  );

  it.each([
    null,
    undefined,
    "",
    "https://evil.com",
    "//evil.com",
    "/\\evil.com",
    "\\/evil.com",
    "javascript:alert(1)",
    // Browsers strip tabs and line breaks, turning these into "//evil.com".
    "/\t/evil.com",
    "/\n/evil.com",
    "/\r\n/evil.com",
    "/\t\\evil.com",
    // A backslash anywhere is read as "/".
    "/x/..\\..\\/evil.com",
    // Other control characters.
    "/\u0000/evil.com",
    "/\u007f/evil.com",
  ])("falls back for %j", (value) => {
    expect(safeNextPath(value, "/investments")).toBe("/investments");
  });

  it("returns the fallback as given, even an empty one", () => {
    expect(safeNextPath("//evil.com", "")).toBe("");
  });

  it("never returns a path that resolves off-site", () => {
    // Every printable ASCII and control character in the second position,
    // where an extra "/" or "\" would make the path protocol-relative.
    for (let code = 0; code < 128; code++) {
      const value = `/${String.fromCharCode(code)}/evil.com`;
      const result = safeNextPath(value, "/fallback");
      expect(new URL(result, BASE).origin, JSON.stringify(value)).toBe(BASE);
    }
  });
});
