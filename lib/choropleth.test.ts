import { describe, expect, it } from "vitest";
import {
  DEFAULT_RAMP,
  RAMP_DIVERGING,
  RAMP_SEQUENTIAL,
  formatCompact,
  legendTicks,
  rampByName,
  rampGradient,
  valueToColor,
} from "./choropleth";

describe("valueToColor", () => {
  it("returns the ramp ends at the extremes", () => {
    expect(valueToColor(0, 0, 10, RAMP_SEQUENTIAL).toLowerCase()).toBe("#4bb0e8");
    expect(valueToColor(10, 0, 10, RAMP_SEQUENTIAL).toLowerCase()).toBe("#e8796f");
  });

  it("clamps values outside the range", () => {
    expect(valueToColor(-5, 0, 10)).toBe(valueToColor(0, 0, 10));
    expect(valueToColor(50, 0, 10)).toBe(valueToColor(10, 0, 10));
  });

  it("returns the mid colour when min === max", () => {
    expect(valueToColor(5, 5, 5).toLowerCase()).toBe("#f0ad00");
  });

  it("falls back for an empty ramp", () => {
    expect(valueToColor(5, 0, 10, [])).toBe("#9aa4a0");
  });
});

describe("rampByName", () => {
  it("picks the named ramp and defaults to sequential", () => {
    expect(rampByName("diverging")).toBe(RAMP_DIVERGING);
    expect(rampByName("nope")).toBe(RAMP_SEQUENTIAL);
    expect(rampByName(null)).toBe(DEFAULT_RAMP);
  });
});

describe("rampGradient", () => {
  it("builds a CSS gradient with every stop", () => {
    expect(rampGradient(RAMP_SEQUENTIAL)).toBe(
      "linear-gradient(90deg, #4BB0E8 0%, #F0AD00 50%, #E8796F 100%)"
    );
  });
});

describe("legendTicks", () => {
  it("splits the range into labelled ticks", () => {
    const ticks = legendTicks(0, 100, 5);
    expect(ticks).toHaveLength(5);
    expect(ticks[0]).toEqual({ value: 0, label: "0" });
    expect(ticks[4]).toEqual({ value: 100, label: "100" });
    expect(ticks[2]).toEqual({ value: 50, label: "50" });
  });

  it("handles a single value", () => {
    expect(legendTicks(3, 3)).toEqual([{ value: 3, label: "3" }]);
  });
});

describe("formatCompact", () => {
  it("formats integers, decimals and thousands", () => {
    expect(formatCompact(4)).toBe("4");
    expect(formatCompact(2.5)).toBe("2.5");
    expect(formatCompact(1500)).toBe("1.5k");
    expect(formatCompact(2000)).toBe("2k");
  });
});
