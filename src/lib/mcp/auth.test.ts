import { describe, it, expect, vi, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  updateMany: vi.fn(),
  getClaims: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: { apiToken: { findUnique: mocks.findUnique, updateMany: mocks.updateMany } },
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({ auth: { getClaims: mocks.getClaims } }),
}));

import { authenticateMcpRequest, parseBearerToken } from "./auth";
import { hashApiToken } from "./tokens";

function requestWith(authorization?: string): Request {
  return new Request("https://app.example/api/mcp", {
    method: "POST",
    headers: authorization ? { authorization } : {},
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.updateMany.mockResolvedValue({ count: 1 });
});

describe("parseBearerToken", () => {
  it.each([
    ["Bearer abc", "abc"],
    ["bearer abc", "abc"],
    ["Bearer   abc  ", "abc"],
    ["Basic abc", null],
    ["Bearer", null],
    ["Bearer a b", null],
    [null, null],
  ])("%s → %s", (header, expected) => {
    expect(parseBearerToken(header)).toBe(expected);
  });
});

describe("authenticateMcpRequest — personal tokens", () => {
  const token = "pmcp_" + "x".repeat(43);

  it("resolves the token's owner by hash and records the use", async () => {
    mocks.findUnique.mockResolvedValue({ id: "tok-1", userId: "user-a", lastUsedAt: null });

    const principal = await authenticateMcpRequest(requestWith(`Bearer ${token}`));

    expect(mocks.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { tokenHash: hashApiToken(token) } })
    );
    expect(principal).toEqual({ userId: "user-a", email: null, via: "token", clientId: "tok-1" });
    expect(mocks.updateMany).toHaveBeenCalledTimes(1);
    expect(mocks.getClaims).not.toHaveBeenCalled();
  });

  it("skips the lastUsedAt write when it was refreshed recently", async () => {
    mocks.findUnique.mockResolvedValue({ id: "tok-1", userId: "user-a", lastUsedAt: new Date() });
    await authenticateMcpRequest(requestWith(`Bearer ${token}`));
    expect(mocks.updateMany).not.toHaveBeenCalled();
  });

  it("rejects unknown tokens", async () => {
    mocks.findUnique.mockResolvedValue(null);
    expect(await authenticateMcpRequest(requestWith(`Bearer ${token}`))).toBeNull();
  });

  it("rejects requests without a bearer token", async () => {
    expect(await authenticateMcpRequest(requestWith())).toBeNull();
    expect(await authenticateMcpRequest(requestWith(`Basic ${token}`))).toBeNull();
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });
});

describe("authenticateMcpRequest — Supabase OAuth tokens", () => {
  const jwt = "eyJhbGciOiJFUzI1NiJ9.payload.signature";

  it("accepts a verified signed-in user's token", async () => {
    mocks.getClaims.mockResolvedValue({
      data: {
        claims: { sub: "user-a", role: "authenticated", email: "a@example.com", client_id: "claude" },
      },
      error: null,
    });

    expect(await authenticateMcpRequest(requestWith(`Bearer ${jwt}`))).toEqual({
      userId: "user-a",
      email: "a@example.com",
      via: "oauth",
      clientId: "claude",
    });
    expect(mocks.getClaims).toHaveBeenCalledWith(jwt);
  });

  it("rejects tokens that are not a signed-in user's", async () => {
    mocks.getClaims.mockResolvedValue({ data: { claims: { role: "anon" } }, error: null });
    expect(await authenticateMcpRequest(requestWith(`Bearer ${jwt}`))).toBeNull();
  });

  it("rejects tokens Supabase cannot verify", async () => {
    mocks.getClaims.mockResolvedValue({ data: null, error: new Error("invalid JWT") });
    expect(await authenticateMcpRequest(requestWith(`Bearer ${jwt}`))).toBeNull();

    mocks.getClaims.mockRejectedValue(new Error("network"));
    expect(await authenticateMcpRequest(requestWith(`Bearer ${jwt}`))).toBeNull();
  });
});
