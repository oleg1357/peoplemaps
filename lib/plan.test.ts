import { describe, expect, it } from "vitest";
import { OWNED_MAP_LIMIT, atMapLimit, mapsLeft, quotaMessage } from "./plan";

describe("OWNED_MAP_LIMIT", () => {
  it("lets one person own five maps", () => {
    expect(OWNED_MAP_LIMIT).toBe(5);
  });
});

describe("mapsLeft", () => {
  it("counts down to zero and never below", () => {
    expect(mapsLeft(0)).toBe(5);
    expect(mapsLeft(4)).toBe(1);
    expect(mapsLeft(5)).toBe(0);
    expect(mapsLeft(9)).toBe(0);
  });
});

describe("atMapLimit", () => {
  it("is true from five maps on", () => {
    expect(atMapLimit(4)).toBe(false);
    expect(atMapLimit(5)).toBe(true);
    expect(atMapLimit(6)).toBe(true);
  });
});

describe("quotaMessage", () => {
  it("says the limit, what is owned and the way out", () => {
    expect(quotaMessage(5)).toContain("up to 5 maps");
    expect(quotaMessage(5)).toContain("already own 5");
    expect(quotaMessage(5)).toContain("Delete one");
  });
});
