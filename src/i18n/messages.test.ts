import { describe, it, expect } from "vitest";
import en from "./messages/en.json";
import es from "./messages/es.json";

function keys(node: object, prefix = ""): string[] {
  return Object.entries(node).flatMap(([k, v]) =>
    typeof v === "object" && v !== null ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`]
  );
}

describe("messages", () => {
  it("has the same keys in every language", () => {
    expect(keys(en).sort()).toEqual(keys(es).sort());
  });
});
