// The universal spot builder's presets: a type of place (a café, a bakery, a
// park) sets the pin, a starting set of tags and a hint at the hours, and the
// person adding the spot fills in the rest. Pure helpers only, so the Sanity
// schema, the API and the map UI can all share them.

import { DEFAULT_MARKER, MARKER_PRESETS } from "./markers-data";
import type { Spot } from "./types";

// What the builder's form holds while a spot is being written (or edited).
export interface SpotDraft {
  name: string;
  street: string;
  city: string;
  zip: string;
  priceLevel: number | null;
  hoursNote: string;
  tagsText: string;
  tip: string;
  marker: string | null;
  markerColor: string | null;
}

export const EMPTY_SPOT_DRAFT: SpotDraft = {
  name: "",
  street: "",
  city: "",
  zip: "",
  priceLevel: null,
  hoursNote: "",
  tagsText: "",
  tip: "",
  marker: null,
  markerColor: null,
};

export interface SpotPreset {
  id: string;
  label: string;
  emoji: string;
  color: string;
  tags: string[];
  hoursNote: string;
}

// One preset per kind of place people actually map: choosing one paints the
// pin and starts the tags, so a spot is never only a name and a pin.
export const SPOT_PRESETS: SpotPreset[] = [
  { id: "cafe", label: "Café", emoji: "\u2615", color: "#8B5A2B", tags: ["coffee", "cafe"], hoursNote: "Daily 08–18" },
  { id: "restaurant", label: "Restaurant", emoji: "\uD83C\uDF7D\uFE0F", color: "#C0392B", tags: ["food", "dinner"], hoursNote: "Lunch & dinner" },
  { id: "bakery", label: "Bakery", emoji: "\uD83E\uDD50", color: "#D08A3B", tags: ["bakery", "pastry"], hoursNote: "Until sold out" },
  { id: "bar", label: "Bar", emoji: "\uD83C\uDF78", color: "#B04A8A", tags: ["drinks", "evening"], hoursNote: "Evenings" },
  { id: "groceries", label: "Groceries", emoji: "\uD83D\uDED2", color: "#27AE60", tags: ["groceries", "shop"], hoursNote: "Daily 08–22" },
  { id: "market", label: "Market", emoji: "\uD83E\uDDFA", color: "#3B9E8A", tags: ["market", "stalls"], hoursNote: "Weekend mornings" },
  { id: "park", label: "Park", emoji: "\uD83C\uDF33", color: "#229954", tags: ["park", "outdoors"], hoursNote: "Always open" },
  { id: "sight", label: "Sightseeing", emoji: "\uD83D\uDCCD", color: "#D90368", tags: ["sight", "landmark"], hoursNote: "" },
  { id: "art", label: "Street art", emoji: "\uD83C\uDFA8", color: "#E67E22", tags: ["art", "mural"], hoursNote: "Always open" },
  { id: "water", label: "Drinking water", emoji: "\uD83D\uDCA7", color: "#2980B9", tags: ["water", "refill"], hoursNote: "Always open" },
  { id: "shop", label: "Shop", emoji: "\uD83D\uDECD\uFE0F", color: "#7D3C98", tags: ["shop", "local"], hoursNote: "" },
  { id: "stay", label: "Stay", emoji: "\uD83D\uDECF\uFE0F", color: "#6C3483", tags: ["stay", "night"], hoursNote: "Check-in after 15:00" },
  { id: "health", label: "Health", emoji: "\uD83D\uDC8A", color: "#148F77", tags: ["health", "pharmacy"], hoursNote: "" },
  { id: "sport", label: "Sport", emoji: "\u26BD", color: "#2E86C1", tags: ["sport", "outdoors"], hoursNote: "" },
  { id: "music", label: "Music", emoji: "\uD83C\uDFB5", color: "#8E44AD", tags: ["music", "live"], hoursNote: "Evenings" },
  { id: "gem", label: "Hidden gem", emoji: "\uD83D\uDC97", color: "#E74C3C", tags: ["hidden-gem"], hoursNote: "" },
];

export const MAX_SPOT_TAGS = 8;

export function presetById(id: string): SpotPreset | null {
  return SPOT_PRESETS.find((p) => p.id === id) ?? null;
}

// The preset a draft is already wearing, matched by its pin's emoji.
export function presetForDraft(draft: SpotDraft): SpotPreset | null {
  if (!draft.marker) return null;
  return SPOT_PRESETS.find((p) => p.emoji === draft.marker) ?? null;
}

// The draft's tags, trimmed, without blanks or duplicates, at most 8.
export function spotDraftTags(draft: SpotDraft): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of draft.tagsText.split(",")) {
    const tag = raw.trim();
    const key = tag.toLowerCase();
    if (!tag || seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
    if (out.length === MAX_SPOT_TAGS) break;
  }
  return out;
}

export function spotDraftHasName(draft: SpotDraft): boolean {
  return draft.name.trim().length > 0;
}

// Picking a preset: its pin and colour win, its tags join the draft's own
// (never replacing what is typed), and its hours hint fills the field unless
// the person has typed hours of their own — switching preset swaps the hint it
// left behind, so the form never mixes two kinds of place.
export function applySpotPreset(draft: SpotDraft, preset: SpotPreset): SpotDraft {
  const merged = [...spotDraftTags(draft)];
  for (const tag of preset.tags) {
    if (merged.length >= MAX_SPOT_TAGS) break;
    if (!merged.some((t) => t.toLowerCase() === tag.toLowerCase())) merged.push(tag);
  }
  const current = presetForDraft(draft);
  const hours = draft.hoursNote.trim();
  const hoursAreAPresetHint =
    !hours || (current !== null && hours === current.hoursNote);
  return {
    ...draft,
    marker: preset.emoji,
    markerColor: preset.color,
    tagsText: merged.join(", "),
    hoursNote: hoursAreAPresetHint ? preset.hoursNote : draft.hoursNote,
  };
}

// Clearing the preset keeps the pin as it is (a custom marker or colour is
// still a choice) and leaves the rest of the draft alone.
export function draftFromSpot(spot: Spot): SpotDraft {
  return {
    name: spot.name ?? "",
    street: spot.street ?? "",
    city: spot.city ?? "",
    zip: spot.zip ? String(spot.zip) : "",
    priceLevel: spot.priceLevel ?? null,
    hoursNote: spot.hoursNote ?? "",
    tagsText: (spot.tags ?? []).join(", "),
    tip: spot.tip ?? "",
    marker: spot.marker ?? null,
    markerColor: spot.markerColor ?? null,
  };
}

// The zip is typed freely, so it is read only when it is a number.
export function spotDraftZip(draft: SpotDraft): number {
  const zip = Number.parseInt(draft.zip.trim(), 10);
  return Number.isFinite(zip) && zip > 0 ? zip : 0;
}

// The pin a draft shows, for its preview: its own, then the map's default.
export function spotDraftMarker(
  draft: SpotDraft,
  mapMarker?: string | null,
  mapColor?: string | null
): { emoji: string; color: string } {
  const emoji = draft.marker ?? mapMarker ?? DEFAULT_MARKER.emoji;
  const preset = MARKER_PRESETS.find((m) => m.emoji === emoji) ?? DEFAULT_MARKER;
  return { emoji: preset.emoji, color: draft.markerColor ?? mapColor ?? preset.color };
}
