import { describe, it, expect } from "vitest";
import { buildContentSecurityPolicy, createNonce } from "./csp";

describe("createNonce", () => {
  it("returns 128 random bits in base64, different on every call", () => {
    const a = createNonce();
    const b = createNonce();
    expect(a).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    expect(a).not.toBe(b);
  });
});

describe("buildContentSecurityPolicy", () => {
  const policy = buildContentSecurityPolicy("abc123", {
    dev: false,
    supabaseUrl: "https://ref.supabase.co",
  });
  const directive = (name: string) =>
    policy.split("; ").find((d) => d.startsWith(`${name} `)) ?? "";

  it("only runs scripts with the nonce, never inline or eval in production", () => {
    expect(directive("script-src")).toBe("script-src 'self' 'nonce-abc123' 'strict-dynamic'");
    expect(policy).not.toContain("'unsafe-eval'");
    expect(directive("script-src")).not.toContain("'unsafe-inline'");
  });

  it("allows eval only in development", () => {
    expect(buildContentSecurityPolicy("n", { dev: true })).toContain("'unsafe-eval'");
  });

  it("restricts connections, plugins, base URI and framing", () => {
    expect(directive("connect-src")).toBe("connect-src 'self' https://ref.supabase.co");
    expect(directive("object-src")).toBe("object-src 'none'");
    expect(directive("base-uri")).toBe("base-uri 'self'");
    expect(directive("frame-ancestors")).toBe("frame-ancestors 'none'");
  });
});
