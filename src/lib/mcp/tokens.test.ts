import { describe, it, expect } from "vitest";
import {
  API_TOKEN_PREFIX,
  apiTokenDisplayPrefix,
  generateApiToken,
  hashApiToken,
  isApiToken,
} from "./tokens";

describe("personal access tokens", () => {
  it("generates prefixed, unique, URL-safe tokens", () => {
    const a = generateApiToken();
    const b = generateApiToken();
    expect(a.startsWith(API_TOKEN_PREFIX)).toBe(true);
    expect(a).toMatch(/^pmcp_[A-Za-z0-9_-]{43}$/);
    expect(a).not.toBe(b);
    expect(isApiToken(a)).toBe(true);
    expect(isApiToken("eyJhbGciOiJIUzI1NiJ9.e30.x")).toBe(false);
  });

  it("hashes deterministically to SHA-256 hex", () => {
    const token = generateApiToken();
    expect(hashApiToken(token)).toBe(hashApiToken(token));
    expect(hashApiToken(token)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashApiToken(token)).not.toBe(hashApiToken(generateApiToken()));
  });

  it("keeps only a short prefix for display", () => {
    const token = generateApiToken();
    const prefix = apiTokenDisplayPrefix(token);
    expect(token.startsWith(prefix)).toBe(true);
    expect(prefix.length).toBe(API_TOKEN_PREFIX.length + 6);
  });
});
