"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  DEFAULT_MARKER,
  MARKER_PRESETS,
  getMarkerColor,
} from "@/lib/markers";
import {
  SPOT_PRESETS,
  applySpotPreset,
  presetForDraft,
  spotDraftHasName,
  spotDraftMarker,
  type SpotDraft,
} from "@/lib/spot-presets";
import { selectInputCls } from "@/lib/utils";

interface MapLike {
  _id: string;
  accentColor?: string | null;
  defaultMarker?: string | null;
  defaultMarkerColor?: string | null;
  submissionNote?: string | null;
  collaborationMode?: "anyone" | "loggedIn" | "invitedOnly" | null;
  allowDuplicateSpots?: boolean | null;
  suggestedTags?: string | null;
}

interface SpotBuilderProps {
  // "add" writes a new spot from a map click; "edit" rewrites one the person
  // added (the same builder, so both offer the presets and every field).
  mode?: "add" | "edit";
  draft: SpotDraft;
  onChange: (next: SpotDraft) => void;
  activeMap: MapLike | null;
  // The pin's place: the map click for a new spot; the spot's own for an edit.
  coords?: [number, number] | null;
  requireFields?: string[];
  duplicateWarning?: string | null;
  error?: string;
  note?: string | null;
  busy?: boolean;
  submitLabel?: string;
  onSubmit: (e: React.FormEvent) => void;
  onCancel?: () => void;
  onTagSuggestion?: (tag: string) => void;
}

function req(reqFields: string[] | undefined, field: string): boolean {
  return !!reqFields?.includes(field);
}

// One builder for every spot: the map's add flow and a contributor editing
// their own spot. A preset (a café, a bakery, a park) paints the pin and
// starts the tags, and every field the map asks for can be typed here.
export function SpotBuilder({
  mode = "add",
  draft,
  onChange,
  activeMap,
  coords,
  requireFields = [],
  duplicateWarning,
  error,
  note,
  busy = false,
  submitLabel,
  onSubmit,
  onCancel,
  onTagSuggestion,
}: SpotBuilderProps) {
  const set = (patch: Partial<SpotDraft>) => onChange({ ...draft, ...patch });
  const activePreset = presetForDraft(draft);
  const pin = spotDraftMarker(
    draft,
    activeMap?.defaultMarker,
    activeMap?.defaultMarkerColor
  );
  const suggestionList = (activeMap?.suggestedTags ?? "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 12);
  const saveLabel = submitLabel ?? (mode === "add" ? "Save spot" : "Save changes");

  return (
    <form
      onSubmit={onSubmit}
      className={
        mode === "add"
          ? "map-form-card spot-builder"
          : "spot-builder spot-builder-inline"
      }
    >

      <div className="spot-builder-head">
        <strong>{mode === "add" ? "Add a spot" : "Edit spot"}</strong>
        {coords ? (
          <span
            className="spot-builder-coords"
            title="The pin's coordinates"
          >
            {coords[0].toFixed(5)}, {coords[1].toFixed(5)}
          </span>
        ) : null}
      </div>

      {/* What kind of place is it? A preset starts the pin, the tags and the
          hours, and the fields below stay free for the details. */}
      <div className="spot-builder-presets" role="group" aria-label="Spot presets">
        {SPOT_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className={`spot-preset ${activePreset?.id === preset.id ? "active" : ""}`}
            aria-pressed={activePreset?.id === preset.id}
            onClick={() => onChange(applySpotPreset(draft, preset))}
            title={preset.tags.length ? `Tags: ${preset.tags.join(", ")}` : undefined}
          >
            <span aria-hidden="true">{preset.emoji}</span>
            {preset.label}
          </button>
        ))}
      </div>

      <div className="spot-builder-fields">
        <Input
          value={draft.name}
          onChange={(e) => set({ name: e.target.value })}
          placeholder="Spot name"
          aria-label="Spot name"
        />
        <div className="grid grid-cols-2 gap-2">
          <Input
            value={draft.street}
            onChange={(e) => set({ street: e.target.value })}
            placeholder={
              req(requireFields, "street") ? "Street (required)" : "Street (optional)"
            }
          />
          <Input
            value={draft.city}
            onChange={(e) => set({ city: e.target.value })}
            placeholder={
              req(requireFields, "city") ? "City (required)" : "City (optional)"
            }
          />
          <Input
            value={draft.zip}
            onChange={(e) => set({ zip: e.target.value })}
            inputMode="numeric"
            placeholder="ZIP (optional)"
            title="ZIP code"
          />
          <select
            value={draft.priceLevel === null ? "" : String(draft.priceLevel)}
            onChange={(e) =>
              set({ priceLevel: e.target.value === "" ? null : Number(e.target.value) })
            }
            title={req(requireFields, "priceLevel") ? "Price level" : "Price level (optional)"}
            className={selectInputCls}
            aria-label="Price level"
          >
            <option value="">
              {req(requireFields, "priceLevel") ? "Price (required)" : "Price (optional)"}
            </option>
            <option value="0">$ — cheap</option>
            <option value="1">$$ — moderate</option>
            <option value="2">$$$ — upscale</option>
            <option value="3">$$$$ — premium</option>
          </select>
          <Input
            value={draft.hoursNote}
            onChange={(e) => set({ hoursNote: e.target.value })}
            placeholder={
              req(requireFields, "hoursNote")
                ? "Hours (required) e.g. Mon–Fri 08:00–18:00"
                : "Hours (optional) e.g. Mon–Fri 08:00–18:00"
            }
            className="col-span-2"
          />
          <Input
            value={draft.tagsText}
            onChange={(e) => set({ tagsText: e.target.value })}
            placeholder={
              req(requireFields, "tags")
                ? "Tags (required, comma separated)"
                : "Tags (optional, comma separated)"
            }
            className="col-span-2"
          />
          <Textarea
            value={draft.tip}
            onChange={(e) => set({ tip: e.target.value })}
            rows={2}
            placeholder={
              req(requireFields, "tip")
                ? "Insider tip (required), e.g. best time to visit"
                : "Insider tip (optional), e.g. best time to visit"
            }
            className="col-span-2"
          />
        </div>

        {suggestionList.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {suggestionList.map((tag) => (
              <button
                type="button"
                key={tag}
                onClick={() =>
                  onTagSuggestion
                    ? onTagSuggestion(tag)
                    : set({
                        tagsText:
                          (draft.tagsText ? `${draft.tagsText.replace(/,\s*$/, "")}, ` : "") +
                          tag,
                      })
                }
                className="rounded-full border bg-surface-2 px-2 py-0.5 text-xs text-muted-foreground transition hover:border-foreground/30 hover:text-foreground"
              >
                {tag}
              </button>
            ))}
          </div>
        )}

        {duplicateWarning && (
          <div className="mt-1.5 rounded-md border border-destructive/40 bg-destructive/5 px-2.5 py-1.5 text-xs text-destructive">
            {duplicateWarning}
          </div>
        )}
        {activeMap?.submissionNote && (
          <div
            className="border-l-[3px] bg-surface-2 px-3 py-1.5 text-xs leading-snug text-muted-foreground"
            style={{ borderLeftColor: activeMap.accentColor ?? DEFAULT_MARKER.color }}
          >
            {activeMap.submissionNote}
          </div>
        )}
        {activeMap?.collaborationMode === "invitedOnly" && (
          <div
            className="border-l-[3px] bg-surface-2 px-3 py-1.5 text-xs leading-snug text-muted-foreground"
            style={{ borderLeftColor: activeMap.accentColor ?? DEFAULT_MARKER.color }}
          >
            This map only accepts spots from the owner and moderators.
          </div>
        )}

        {/* The pin: a preset's emoji and colour, or any of the catalog's. */}
        <div className="marker-picker-inline">
          {MARKER_PRESETS.map((m) => (
            <button
              key={m.id}
              type="button"
              title={m.label}
              aria-label={`Pin: ${m.label}`}
              aria-pressed={draft.marker === m.emoji}
              className={`marker-opt ${draft.marker === m.emoji ? "active" : ""}`}
              onClick={() => set({ marker: m.emoji, markerColor: m.color })}
            >
              {m.emoji}
            </button>
          ))}
          <input
            type="color"
            value={getMarkerColor(draft.markerColor)}
            onChange={(e) => set({ markerColor: e.target.value })}
            title="Custom color"
          />
        </div>

      </div>

      {note && <p className="text-xs text-muted-foreground">{note}</p>}
      {error && <p className="text-sm text-destructive">{error}</p>}

      <div className="flex items-center gap-2">
        <span
          className="pm-marker"
          aria-hidden="true"
          style={{ width: 28, height: 28, background: pin.color }}
        >
          <span>{pin.emoji}</span>
        </span>
        <Button type="submit" disabled={busy || !spotDraftHasName(draft)}>
          {saveLabel}
        </Button>
        {onCancel && (
          <Button
            type="button"
            variant="outline"
            className="ml-auto"
            onClick={onCancel}
          >
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
