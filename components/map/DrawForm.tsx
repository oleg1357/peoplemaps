"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDistance, formatArea, type Units } from "@/lib/geo";

export type DrawKind = "zone" | "route" | "circle";

interface DrawFormProps {
  drawMode: DrawKind;
  drawPoints: [number, number][];
  drawUndo: [number, number][][];
  drawRedo: [number, number][][];
  drawName: string;
  setDrawName: (v: string) => void;
  drawDesc: string;
  setDrawDesc: (v: string) => void;
  drawColor: string;
  setDrawColor: (v: string) => void;
  // Circle zones: the centre plus an editable radius in metres.
  drawCenter: [number, number] | null;
  drawRadius: string;
  setDrawRadius: (v: string) => void;
  // Live size of the shape (polygon area, route length, circle radius).
  drawSize?: string | null;
  // The map's units for the radius/area hints (metric by default).
  units?: Units;
  // Zones only: the choropleth value, trust count and zone-overlap note.
  drawValue: string;
  setDrawValue: (v: string) => void;
  drawCount: string;
  setDrawCount: (v: string) => void;
  overlapNote?: string | null;
  // Set when an existing shape is being redrawn.
  editing?: boolean;
  drawError: string;
  handleUndoPoint: () => void;
  handleRedoPoint: () => void;
  cancelDraw: () => void;
  saveDraw: (type: DrawKind) => void;
}

function hintFor(
  mode: DrawKind,
  placed: number,
  center: [number, number] | null
): string {
  if (mode === "circle") {
    return center
      ? "Click a point on the edge to set the radius (or type it below)."
      : "Click the map to place the circle's centre.";
  }
  if (mode === "zone") {
    return `Click the map to place corners — ${placed} placed, need at least 3.`;
  }
  return `Click the map to place points — ${placed} placed, need at least 2.`;
}

export function DrawForm({
  drawMode,
  drawPoints,
  drawUndo,
  drawRedo,
  drawName,
  setDrawName,
  drawDesc,
  setDrawDesc,
  drawColor,
  setDrawColor,
  drawCenter,
  drawRadius,
  setDrawRadius,
  drawSize,
  units = "metric",
  drawValue,
  setDrawValue,
  drawCount,
  setDrawCount,
  overlapNote,
  editing = false,
  drawError,
  handleUndoPoint,
  handleRedoPoint,
  cancelDraw,
  saveDraw,
}: DrawFormProps) {
  const isZone = drawMode === "zone";
  const isCircle = drawMode === "circle";
  const label = isCircle ? "circle" : isZone ? "zone" : "route";
  const placed = isCircle ? (drawCenter ? 1 : 0) : drawPoints.length;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        saveDraw(drawMode);
      }}
      className="map-form-card"
    >
      <div className="flex items-center justify-between gap-2">
        <strong className="text-[15px] font-bold">
          {editing ? "Redraw" : "Add"} {label}
        </strong>
        <span className="rounded-full bg-chip px-2.5 py-0.5 text-[11px] font-semibold text-green-text">
          {drawSize ?? (isCircle ? "circle" : isZone ? "polygon" : "route")}
        </span>
      </div>
      <span className="text-xs leading-snug text-muted-foreground">
        {hintFor(drawMode, placed, drawCenter)}
      </span>
      <div className="flex gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={handleUndoPoint}
          disabled={drawUndo.length === 0}
        >
          Undo point
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={handleRedoPoint}
          disabled={drawRedo.length === 0}
        >
          Redo point
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={cancelDraw}>
          Cancel
        </Button>
      </div>
      <Input
        value={drawName}
        onChange={(e) => setDrawName(e.target.value)}
        placeholder={`${isCircle ? "Circle" : isZone ? "Zone" : "Route"} name (required)`}
      />
      <Input
        value={drawDesc}
        onChange={(e) => setDrawDesc(e.target.value)}
        placeholder="Description (optional)"
      />
      {isCircle && (
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">
            Radius{Number(drawRadius) > 0 ? ` — ${formatDistance(Number(drawRadius), units)}` : ""}
          </span>
          <Input
            type="number"
            step="any"
            min="10"
            max="50000"
            value={drawRadius}
            onChange={(e) => setDrawRadius(e.target.value)}
            placeholder="Radius in metres (e.g. 600)"
            title="Circle radius in metres — click the edge on the map or type it here"
          />
        </label>
      )}
      {isZone && (
        <div className="flex gap-2">
          <div className="flex flex-1 flex-col gap-1">
            <span className="text-xs text-muted-foreground">Value</span>
            <Input
              type="number"
              step="any"
              min="0"
              value={drawValue}
              onChange={(e) => setDrawValue(e.target.value)}
              placeholder="e.g. 1500"
              title="Numeric value shown in the choropleth overlay (optional)"
            />
          </div>
          <div className="flex flex-1 flex-col gap-1">
            <span className="text-xs text-muted-foreground">Count</span>
            <Input
              type="number"
              step="1"
              min="0"
              value={drawCount}
              onChange={(e) => setDrawCount(e.target.value)}
              placeholder="reports"
              title="How many submissions back this value (trust signal)"
            />
          </div>
        </div>
      )}
      <div className="flex items-center gap-2">
        <span className="text-xs text-muted-foreground">Color</span>
        <Input
          type="color"
          value={drawColor}
          onChange={(e) => setDrawColor(e.target.value)}
          title="Color"
          className="h-10 w-10 cursor-pointer p-1"
        />
        <Input
          type="text"
          value={drawColor}
          onChange={(e) => { if (/^#[0-9a-fA-F]{3,8}$/.test(e.target.value)) setDrawColor(e.target.value); }}
          pattern="#[0-9a-fA-F]{3,8}"
          title="Hex color"
          className="w-[92px] font-mono text-[13px]"
        />
      </div>
      {isCircle && drawCenter && Number(drawRadius) > 0 && (
        <span className="text-[11px] text-muted-foreground">
          Covers ≈ {formatArea(Math.PI * Number(drawRadius) ** 2, units)}
        </span>
      )}
      {overlapNote && (
        <span className="rounded-[var(--radius-sm)] border border-warning/50 bg-warning/10 px-2.5 py-1.5 text-[12px] leading-snug text-warning">
          {overlapNote}
        </span>
      )}
      {drawError && (
        <div className="text-xs text-destructive">
          <strong>Could not add {label}:</strong> {drawError}
        </div>
      )}
      <Button
        type="submit"
        title={!drawName.trim() ? "Enter a name to save" : undefined}
      >
        Save {label}
      </Button>
    </form>
  );
}
