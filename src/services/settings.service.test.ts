import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const findUnique = vi.fn();
const updateMany = vi.fn();
vi.mock("@/lib/db", () => ({
  db: {
    settings: {
      findUnique: (...args: unknown[]) => findUnique(...args),
      updateMany: (...args: unknown[]) => updateMany(...args),
    },
  },
}));

import { encryptPlaintextSecrets, getGmailSettings } from "./settings.service";
import { decrypt } from "@/lib/crypto";

const KEY = "a".repeat(64);
const ORIGINAL_KEY = process.env.ENCRYPTION_KEY;

beforeEach(() => {
  findUnique.mockReset();
  updateMany.mockReset().mockResolvedValue({ count: 1 });
  process.env.ENCRYPTION_KEY = KEY;
});

afterEach(() => {
  if (ORIGINAL_KEY === undefined) delete process.env.ENCRYPTION_KEY;
  else process.env.ENCRYPTION_KEY = ORIGINAL_KEY;
});

describe("encryptPlaintextSecrets", () => {
  it("re-encrypts plaintext secrets in place", async () => {
    await encryptPlaintextSecrets("user-a", {
      eodhdApiKey: "plain:eodhd-key",
      gmailRefreshToken: "plain:refresh-token",
    });

    expect(updateMany).toHaveBeenCalledTimes(1);
    const { where, data } = updateMany.mock.calls[0][0];
    expect(where).toEqual({ userId: "user-a" });
    expect(data.eodhdApiKey).not.toContain("eodhd-key");
    expect(decrypt(data.eodhdApiKey)).toBe("eodhd-key");
    expect(decrypt(data.gmailRefreshToken)).toBe("refresh-token");
  });

  it("leaves encrypted and empty values alone", async () => {
    await encryptPlaintextSecrets("user-a", { eodhdApiKey: "aa:bb:cc", gmailRefreshToken: null });
    expect(updateMany).not.toHaveBeenCalled();
  });

  it("does nothing without an encryption key", async () => {
    delete process.env.ENCRYPTION_KEY;
    await encryptPlaintextSecrets("user-a", { eodhdApiKey: "plain:eodhd-key" });
    expect(updateMany).not.toHaveBeenCalled();
  });

  it("never throws: a failed write is logged and the value keeps working", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    updateMany.mockRejectedValue(new Error("db down"));
    await expect(
      encryptPlaintextSecrets("user-a", { eodhdApiKey: "plain:eodhd-key" })
    ).resolves.toBeUndefined();
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });
});

describe("getGmailSettings", () => {
  it("returns the token and upgrades a plaintext one on read", async () => {
    findUnique.mockResolvedValue({
      gmailConnected: true,
      gmailRefreshToken: "plain:refresh-token",
      lastGmailImport: null,
    });

    const settings = await getGmailSettings("user-a");

    expect(settings.refreshToken).toBe("refresh-token");
    expect(decrypt(updateMany.mock.calls[0][0].data.gmailRefreshToken)).toBe("refresh-token");
  });
});
