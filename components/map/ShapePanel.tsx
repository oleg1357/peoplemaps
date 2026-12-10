"use client";

import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  formatArea,
  formatDistance,
  polygonArea,
  polylineLength,
  type Units,
} from "@/lib/geo";
import { getMarkerColor } from "@/lib/markers-data";
import { useDialogA11y } from "@/lib/useDialogA11y";
import type { Zone, Route } from "@/lib/types";

export interface ShapePanelProps {
  // The map's units for the size line (metric by default).
  units?: Units;
  kind: "zone" | "route";
  draft: Zone | Route;
  canEdit: boolean;
  canModerate: boolean;
  busy: boolean;
  error: string;
  confirmingDelete: boolean;
  onChange: (patch: Partial<Zone & Route>) => void;
  onSave: () => void;
  onRedraw: () => void;
  onDelete: () => void;
  onToggleDeleteConfirm: () => void;
  onToggleHidden: () => void;
  onApprove: () => void;
  onReject: () => void;
  onClose: () => void;
}

const MODERATION_LABEL: Record<string, string> = {
  pending: "Pending review",
  approved: "Approved",
  rejected: "Rejected",
};

function kindLabel(shape: Zone | Route): string {
  if ("shape" in shape) return shape.shape === "circle" ? "Circle" : "Polygon";
  return "Polyline";
}

function sizeLabel(shape: Zone | Route, units: Units): string {
  if ("shape" in shape) {
    if (shape.shape === "circle") {
      return shape.radius ? `r ${formatDistance(shape.radius, units)}` : "circle";
    }
    const area = polygonArea(shape.points ?? []);
    return area > 0 ? formatArea(area, units) : "polygon";
  }
  return formatDistance(polylineLength(shape.points ?? []), units);
}

// Details + actions for a zone or route picked on the map: rename, describe,
// recolour, re-value, redraw its outline/radius, hide or delete it. Only the
// person who drew it (or a map moderator) gets the edit controls.
export function ShapePanel({
  units = "metric",
  kind,
  draft,
  canEdit,
  canModerate,
  busy,
  error,
  confirmingDelete,
  onChange,
  onSave,
  onRedraw,
  onDelete,
  onToggleDeleteConfirm,
  onToggleHidden,
  onApprove,
  onReject,
  onClose,
}: ShapePanelProps) {
  const isZone = kind === "zone";
  const zone = isZone ? (draft as Zone) : null;
  const moderation = draft.moderation;
  const color = draft.color || "#888888";

  // Same keyboard handling as the spot panel: focus in on open, Tab inside,
  // Escape to close, focus back to the shape on the map.
  const panelRef = useRef<HTMLDivElement>(null);
  useDialogA11y(panelRef, true, onClose);

  return (
    <div id="shape-details" ref={panelRef}>
      <div className="relative border-b border-border bg-surface-2 px-5 pt-3.5 pb-3">
        <button
          type="button"
          className="absolute top-3 right-3.5 rounded-full bg-ink/5 px-2.5 py-1 text-[13px] font-semibold text-muted-foreground transition-colors hover:bg-ink/10 hover:text-ink"
          onClick={onClose}
          title="Close"
          aria-label="Close"
        >
          ✕
        </button>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-chip px-2 py-[2px] text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            {isZone ? "Zone" : "Route"}
          </span>
          <span className="rounded-full bg-green/12 px-2 py-[2px] text-[10px] font-bold uppercase tracking-wider text-green-text">
            {kindLabel(draft)}
          </span>
          {moderation && (
            <span className={`chip chip-${moderation}`}>
              {MODERATION_LABEL[moderation] ?? moderation}
            </span>
          )}
          {draft.hidden && <span className="chip chip-hidden">hidden</span>}
        </div>
        <h2 className="mt-2 mb-0 pr-10 text-[1.15em] leading-tight font-bold">
          {draft.name || (isZone ? "Zone" : "Route")}
        </h2>
        <p className="mt-1 mb-0 flex items-center gap-2 text-[12px] text-muted-foreground">
          <span
            className="inline-block h-3.5 w-3.5 rounded-full border border-black/20"
            style={{ background: getMarkerColor(color) }}
            aria-hidden="true"
          />
          {sizeLabel(draft, units)}
          {zone && Number.isFinite(zone.value) && (
            <> · value {zone.value}</>
          )}
        </p>
      </div>

      <div className="flex flex-col gap-3 overflow-y-auto p-5">
        {error && <p className="m-0 text-sm text-destructive">{error}</p>}

        {canEdit ? (
          <>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-muted-foreground">
                Name
              </span>
              <Input
                value={draft.name}
                onChange={(e) => onChange({ name: e.target.value })}
                placeholder={`${isZone ? "Zone" : "Route"} name`}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-muted-foreground">
                Description
              </span>
              <Textarea
                rows={2}
                value={draft.description ?? ""}
                onChange={(e) => onChange({ description: e.target.value })}
                placeholder="What is this shape for?"
              />
            </label>
            {zone && zone.shape === "circle" ? (
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-muted-foreground">
                  Radius (metres)
                </span>
                <Input
                  type="number"
                  step="any"
                  min="10"
                  max="50000"
                  value={zone.radius ?? ""}
                  onChange={(e) =>
                    onChange({ radius: Number(e.target.value) || null } as Partial<Zone>)
                  }
                  placeholder="e.g. 600"
                />
              </label>
            ) : null}
            {zone && (
              <div className="flex gap-2">
                <label className="flex flex-1 flex-col gap-1">
                  <span className="text-xs font-semibold text-muted-foreground">
                    Value
                  </span>
                  <Input
                    type="number"
                    step="any"
                    value={Number.isFinite(zone.value) ? (zone.value as number) : ""}
                    onChange={(e) =>
                      onChange({
                        value: e.target.value === "" ? null : Number(e.target.value),
                      } as Partial<Zone>)
                    }
                    placeholder="auto"
                    title="Choropleth value; blank auto-averages the spots inside"
                  />
                </label>
                <label className="flex flex-1 flex-col gap-1">
                  <span className="text-xs font-semibold text-muted-foreground">
                    Reports
                  </span>
                  <Input
                    type="number"
                    step="1"
                    min="0"
                    value={Number.isFinite(zone.valueCount) ? (zone.valueCount as number) : ""}
                    onChange={(e) =>
                      onChange({
                        valueCount:
                          e.target.value === "" ? null : Math.max(0, Number(e.target.value)),
                      } as Partial<Zone>)
                    }
                    placeholder="—"
                    title="How many submissions back this value"
                  />
                </label>
              </div>
            )}
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-muted-foreground">
                Color
              </span>
              <Input
                type="color"
                value={color}
                onChange={(e) => onChange({ color: e.target.value })}
                title="Color"
                className="h-9 w-9 cursor-pointer p-1"
              />
              <Input
                type="text"
                value={color}
                onChange={(e) => {
                  if (/^#[0-9a-fA-F]{3,8}$/.test(e.target.value)) {
                    onChange({ color: e.target.value });
                  }
                }}
                className="w-[92px] font-mono text-[13px]"
                title="Hex color"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" onClick={onSave} disabled={busy}>
                {busy ? "Saving…" : "Save changes"}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onRedraw}
                disabled={busy}
                title="Draw the outline (or radius) again"
              >
                Redraw shape
              </Button>
            </div>
          </>
        ) : (
          draft.description && (
            <p className="m-0 text-[13px] leading-relaxed text-muted-foreground">
              {draft.description}
            </p>
          )
        )}

        {canModerate && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface-2 px-3 py-2">
            <span className="text-xs font-semibold text-muted-foreground">
              Moderate
            </span>
            <Button
              type="button"
              size="sm"
              onClick={onApprove}
              disabled={busy || moderation === "approved"}
            >
              Approve
            </Button>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              onClick={onReject}
              disabled={busy || moderation === "rejected"}
            >
              Reject
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onToggleHidden}
              disabled={busy}
            >
              {draft.hidden ? "Restore" : "Hide"}
            </Button>
          </div>
        )}

        {(canEdit || canModerate) && (
          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
            {confirmingDelete ? (
              <>
                <span className="text-[13px] font-medium text-destructive">
                  Delete this {kind}?
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  onClick={onDelete}
                  disabled={busy}
                >
                  Yes, delete
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={onToggleDeleteConfirm}
                >
                  Keep
                </Button>
              </>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={onToggleDeleteConfirm}
                disabled={busy}
              >
                Delete {kind}
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
