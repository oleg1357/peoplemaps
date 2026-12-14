import { describe, expect, it } from "vitest";
import { MARKER_PRESETS } from "./markers-data";
import {
  EMPTY_SPOT_DRAFT,
  MAX_SPOT_TAGS,
  SPOT_PRESETS,
  applySpotPreset,
  draftFromSpot,
  presetById,
  presetForDraft,
  spotDraftHasName,
  spotDraftMarker,
  spotDraftTags,
  spotDraftZip,
  type SpotDraft,
} from "./spot-presets";
import type { Spot } from "./types";

const cafe = presetById("cafe")!;
const bakery = presetById("bakery")!;

describe("SPOT_PRESETS", () => {
  it("has unique ids and labels", () => {
    expect(new Set(SPOT_PRESETS.map((p) => p.id)).size).toBe(SPOT_PRESETS.length);
    expect(new Set(SPOT_PRESETS.map((p) => p.label)).size).toBe(
      SPOT_PRESETS.length
    );
  });

  it("uses pins from the marker catalog", () => {
    for (const preset of SPOT_PRESETS) {
      expect(MARKER_PRESETS.some((m) => m.emoji === preset.emoji)).toBe(true);
    }
  });

  it("gives every preset at least one starting tag", () => {
    for (const preset of SPOT_PRESETS) {
      expect(preset.tags.length).toBeGreaterThan(0);
    }
  });
});

describe("presetById", () => {
  it("finds a preset and misses an unknown one", () => {
    expect(presetById("cafe")?.label).toBe("Café");
    expect(presetById("not-a-preset")).toBeNull();
  });
});

describe("applySpotPreset", () => {
  it("paints the pin and starts the tags", () => {
    const next = applySpotPreset(EMPTY_SPOT_DRAFT, cafe);
    expect(next.marker).toBe(cafe.emoji);
    expect(next.markerColor).toBe(cafe.color);
    expect(next.tagsText).toBe("coffee, cafe");
    expect(next.hoursNote).toBe(cafe.hoursNote);
  });

  it("keeps what is already typed", () => {
    const typed: SpotDraft = {
      ...EMPTY_SPOT_DRAFT,
      name: "Prolog",
      street: "Guldbergsgade 20",
      city: "Copenhagen",
      zip: "2200",
      priceLevel: 2,
      hoursNote: "Daily 08–18",
      tagsText: "pour-over",
      tip: "Ask for the filter",
    };
    const next = applySpotPreset(typed, cafe);
    expect(next.name).toBe("Prolog");
    expect(next.street).toBe("Guldbergsgade 20");
    expect(next.city).toBe("Copenhagen");
    expect(next.zip).toBe("2200");
    expect(next.priceLevel).toBe(2);
    expect(next.tip).toBe("Ask for the filter");
    // The typed hours win; the preset only fills an empty field.
    expect(next.hoursNote).toBe("Daily 08–18");
    // The preset's tags join the typed one, without replacing it.
    expect(spotDraftTags(next)).toEqual(["pour-over", "coffee", "cafe"]);
  });

  it("never repeats a tag and stops at the cap", () => {
    const full: SpotDraft = {
      ...EMPTY_SPOT_DRAFT,
      tagsText: "coffee, cafe, one, two, three, four, five, six",
    };
    const next = applySpotPreset(full, cafe);
    expect(spotDraftTags(next)).toHaveLength(MAX_SPOT_TAGS);
    const once = applySpotPreset(applySpotPreset(EMPTY_SPOT_DRAFT, cafe), cafe);
    expect(spotDraftTags(once)).toEqual(["coffee", "cafe"]);
  });

  it("switches from one preset to another", () => {
    const next = applySpotPreset(applySpotPreset(EMPTY_SPOT_DRAFT, cafe), bakery);
    expect(next.marker).toBe(bakery.emoji);
    expect(spotDraftTags(next)).toEqual(["coffee", "cafe", "bakery", "pastry"]);
    expect(next.hoursNote).toBe(bakery.hoursNote);
  });
});

describe("spotDraftTags", () => {
  it("trims, drops blanks and de-duplicates case-insensitively", () => {
    expect(spotDraftTags({ ...EMPTY_SPOT_DRAFT, tagsText: " coffee , , CAFE,coffee" })).toEqual([
      "coffee",
      "CAFE",
    ]);
    expect(spotDraftTags(EMPTY_SPOT_DRAFT)).toEqual([]);
  });
});

describe("presetForDraft", () => {
  it("matches the pin a draft wears", () => {
    expect(presetForDraft(applySpotPreset(EMPTY_SPOT_DRAFT, bakery))?.id).toBe(
      "bakery"
    );
    expect(presetForDraft({ ...EMPTY_SPOT_DRAFT, marker: "🍕" })).toBeNull();
    expect(presetForDraft(EMPTY_SPOT_DRAFT)).toBeNull();
  });
});

describe("draftFromSpot", () => {
  const spot: Spot = {
    _id: "spot-1",
    mapId: "map-1",
    name: "SilverKrogen",
    street: "Strandvejen 11",
    city: "Copenhagen",
    zip: 2900,
    lat: 55.7,
    lng: 12.6,
    priceLevel: 1,
    hoursNote: "Tue–Sun 12–20",
    tags: ["fish", "harbour"],
    tip: "Book the window table",
    marker: "🍽️",
    markerColor: "#C0392B",
    status: "open",
    createdAt: "2025-06-01T09:00:00.000Z",
  };

  it("opens the builder on a spot's own fields", () => {
    const draft = draftFromSpot(spot);
    expect(draft.name).toBe("SilverKrogen");
    expect(draft.zip).toBe("2900");
    expect(draft.priceLevel).toBe(1);
    expect(draft.tagsText).toBe("fish, harbour");
    expect(draft.marker).toBe("🍽️");
    expect(draft.markerColor).toBe("#C0392B");
  });

  it("keeps a spot without optional fields empty", () => {
    const draft = draftFromSpot({ ...spot, zip: 0, tags: [], tip: "", marker: null, markerColor: null });
    expect(draft.zip).toBe("");
    expect(draft.tagsText).toBe("");
    expect(draft.tip).toBe("");
    expect(draft.marker).toBeNull();
    expect(draft.markerColor).toBeNull();
  });
});

describe("spotDraftZip", () => {
  it("reads a typed zip and ignores the rest", () => {
    expect(spotDraftZip({ ...EMPTY_SPOT_DRAFT, zip: "2200" })).toBe(2200);
    expect(spotDraftZip({ ...EMPTY_SPOT_DRAFT, zip: " 2200 " })).toBe(2200);
    expect(spotDraftZip({ ...EMPTY_SPOT_DRAFT, zip: "" })).toBe(0);
    expect(spotDraftZip({ ...EMPTY_SPOT_DRAFT, zip: "abc" })).toBe(0);
    expect(spotDraftZip({ ...EMPTY_SPOT_DRAFT, zip: "-12" })).toBe(0);
  });
});

describe("spotDraftMarker", () => {
  it("prefers the draft's pin, then the map's, then the default", () => {
    expect(spotDraftMarker({ ...EMPTY_SPOT_DRAFT, marker: "☕" }).emoji).toBe("☕");
    expect(spotDraftMarker(EMPTY_SPOT_DRAFT, "🌳").emoji).toBe("🌳");
    expect(spotDraftMarker(EMPTY_SPOT_DRAFT).emoji).toBe(MARKER_PRESETS[0].emoji);
    expect(
      spotDraftMarker({ ...EMPTY_SPOT_DRAFT, markerColor: "#123456" }).color
    ).toBe("#123456");
    expect(spotDraftMarker(EMPTY_SPOT_DRAFT, null, "#abcdef").color).toBe("#abcdef");
  });
});

describe("spotDraftHasName", () => {
  it("needs a name before it can be saved", () => {
    expect(spotDraftHasName(EMPTY_SPOT_DRAFT)).toBe(false);
    expect(spotDraftHasName({ ...EMPTY_SPOT_DRAFT, name: "   " })).toBe(false);
    expect(spotDraftHasName({ ...EMPTY_SPOT_DRAFT, name: "Kødbyens Ostemarked" })).toBe(
      true
    );
  });
});
