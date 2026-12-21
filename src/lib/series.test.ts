import { describe, it, expect } from "vitest";
import { extendSeriesBack } from "./series";

describe("extendSeriesBack", () => {
  const recent = [
    { date: "2026-01-02", close: 20 },
    { date: "2026-01-05", close: 22 },
  ];

  it("prepends only the points before the recent series", () => {
    const older = [
      { date: "2024-03-04", close: 10 },
      { date: "2026-01-02", close: 20 },
      { date: "2026-01-05", close: 99 },
    ];
    expect(extendSeriesBack(recent, older)).toEqual([
      { date: "2024-03-04", close: 10 },
      ...recent,
    ]);
  });

  it("rescales the older closes at the first shared date", () => {
    // The recent source is dividend-adjusted: 20 where the raw close was 40.
    const older = [
      { date: "2024-03-04", close: 30 },
      { date: "2026-01-02", close: 40 },
    ];
    expect(extendSeriesBack(recent, older)[0]).toEqual({ date: "2024-03-04", close: 15 });
  });

  it("returns whichever series exists when the other is empty", () => {
    expect(extendSeriesBack([], recent)).toEqual(recent);
    expect(extendSeriesBack(recent, [])).toEqual(recent);
  });
});
