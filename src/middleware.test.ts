import { describe, it, expect } from "vitest";
import { config } from "./middleware";

const requiresSession = (path: string) => new RegExp(`^${config.matcher[0]}$`).test(path);

describe("middleware matcher", () => {
  it.each(["/", "/investments", "/api/prices/refresh/stream", "/api/auth/gmail", "/api/cronicle"])(
    "asks for a session on %s",
    (path) => expect(requiresSession(path)).toBe(true)
  );

  // These check a bearer token themselves and are called without a cookie.
  it.each(["/api/cron/update-prices", "/api/mcp", "/.well-known/oauth-protected-resource"])(
    "leaves %s to its own authentication",
    (path) => expect(requiresSession(path)).toBe(false)
  );
});
