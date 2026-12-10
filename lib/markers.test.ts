import { describe, expect, it } from "vitest";
import {
  DEFAULT_MARKER,
  MARKER_COLORS,
  MARKER_PRESETS,
  getMarkerColor,
  MARKER_SHAPES,
  MARKER_SIZES,
  hasValidColor,
  markerShapeStyle,
  isMarkerShape,
  markerSizePx,
  markerWrapClassName,
  resolveMarker,
  sanitizeMarkerEmoji,
} from "./markers-data";

describe("hasValidColor", () => {
  it("accepts hex colours and rejects the rest", () => {
    expect(hasValidColor("#61C67A")).toBe(true);
    expect(hasValidColor("#abc")).toBe(true);
    expect(hasValidColor("red")).toBe(false);
    expect(hasValidColor(null)).toBe(false);
  });
});

describe("getMarkerColor", () => {
  it("keeps a valid colour and falls back otherwise", () => {
    expect(getMarkerColor("#123456")).toBe("#123456");
    expect(getMarkerColor("nope")).toBe(DEFAULT_MARKER.color);
    expect(getMarkerColor(null, "#000000")).toBe("#000000");
  });
});

describe("resolveMarker", () => {
  it("prefers the spot's emoji, then the map's, then the default", () => {
    const coffee = MARKER_PRESETS.find((m) => m.id === "coffee")!;
    expect(resolveMarker(coffee.emoji).emoji).toBe(coffee.emoji);
    expect(resolveMarker(null, coffee.emoji).emoji).toBe(coffee.emoji);
    expect(resolveMarker(null, null).emoji).toBe(DEFAULT_MARKER.emoji);
    expect(resolveMarker("not-an-emoji").emoji).toBe(DEFAULT_MARKER.emoji);
  });

  it("takes the colour from the map when the spot has no preset", () => {
    expect(resolveMarker(null, null, "#123456").color).toBe("#123456");
  });
});

describe("sanitizeMarkerEmoji", () => {
  it("keeps a known emoji and trims the rest", () => {
    expect(sanitizeMarkerEmoji(DEFAULT_MARKER.emoji)).toBe(DEFAULT_MARKER.emoji);
    expect(sanitizeMarkerEmoji("🍕")).toBeNull();
    expect(sanitizeMarkerEmoji("")).toBeNull();
    expect(sanitizeMarkerEmoji(null)).toBeNull();
  });
});

describe("MARKER_COLORS", () => {
  it("is a de-duplicated list of valid hex colours", () => {
    expect(MARKER_COLORS.length).toBeGreaterThan(3);
    expect(new Set(MARKER_COLORS).size).toBe(MARKER_COLORS.length);
    for (const c of MARKER_COLORS) expect(hasValidColor(c)).toBe(true);
  });
});

describe("markerWrapClassName", () => {
  it("gives the selected pin its own class", () => {
    expect(markerWrapClassName()).toBe("pm-marker-wrap");
    expect(markerWrapClassName(false)).toBe("pm-marker-wrap");
    expect(markerWrapClassName(true)).toBe("pm-marker-wrap selected");
    expect(markerWrapClassName(false, "closed")).toBe(
      "pm-marker-wrap status-closed"
    );
    expect(markerWrapClassName(true, "open")).toBe(
      "pm-marker-wrap selected status-open"
    );
  });
});

describe("markerSizePx", () => {
  it("maps the three pin sizes and falls back to medium", () => {
    expect(markerSizePx("small")).toBe(MARKER_SIZES.small);
    expect(markerSizePx("medium")).toBe(MARKER_SIZES.medium);
    expect(markerSizePx("large")).toBe(MARKER_SIZES.large);
    expect(markerSizePx(null)).toBe(MARKER_SIZES.medium);
    expect(markerSizePx("huge")).toBe(MARKER_SIZES.medium);
  });
});

describe("markerShapeStyle", () => {
  it("keeps a pin on its point, and centres a smaller dot", () => {
    expect(markerShapeStyle("circle", 38)).toEqual({
      size: 38,
      radius: "50%",
      anchorY: 34,
    });
    expect(markerShapeStyle("square", 38).radius).toBe("26%");
    const dot = markerShapeStyle("dot", 38);
    expect(dot.size).toBe(21);
    expect(dot.anchorY).toBe(19);
    for (const { value } of MARKER_SHAPES) expect(isMarkerShape(value)).toBe(true);
    expect(isMarkerShape("pin")).toBe(false);
  });
});
