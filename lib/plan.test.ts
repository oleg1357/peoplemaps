import { describe, expect, it } from "vitest";
import { quotaMessage } from "./plan";

describe("quotaMessage", () => {
  it("says one private map in words, and a number for the public maps", () => {
    expect(quotaMessage("private", 1)).toContain("one private map");
    expect(quotaMessage("private", 3)).toContain("up to 3 private maps");
    expect(quotaMessage("public", 2)).toContain("up to 2 public maps");
    for (const message of [
      quotaMessage("private", 1),
      quotaMessage("public", 2),
    ]) {
      expect(message).toContain("Upgrade to Pro");
    }
  });
});
