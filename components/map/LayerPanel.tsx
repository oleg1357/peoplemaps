"use client";

import { Switch } from "@/components/ui/switch";
import { RAMP_BY_NAME, rampGradient, type ChoroplethRampName } from "@/lib/choropleth";
import type { Zone, Route } from "@/lib/types";

interface LayerPanelProps {
  // The map's zones and routes, listed so they can be opened with the keyboard:
  // on the map they are shapes only a pointer can hit.
  zones: Zone[];
  routes: Route[];
  onOpenShape: (kind: "zone" | "route", doc: Zone | Route) => void;
  showSpots: boolean;
  setShowSpots: (v: boolean) => void;
  showZones: boolean;
  setShowZones: (v: boolean) => void;
  showRoutes: boolean;
  setShowRoutes: (v: boolean) => void;
  choropleth: boolean;
  setChoropleth: (v: boolean) => void;
  hasChoroplethData: boolean;
  heatmap: boolean;
  setHeatmap: (v: boolean) => void;
  heatmapReady: boolean;
  rampName: ChoroplethRampName;
  setRampName: (n: ChoroplethRampName) => void;
  metric: "priceLevel" | "rating";
  onClose: () => void;
}

const RAMP_OPTIONS: { value: ChoroplethRampName; label: string }[] = [
  { value: "sequential", label: "Sequential" },
  { value: "diverging", label: "Diverging" },
];

function LayerRow({
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div
      className={`layer-row ${disabled ? "layer-row-disabled" : ""}`}
      title={description}
    >
      <span className="layer-row-text">
        {label}
        {description && <small>{description}</small>}
      </span>
      <Switch
        checked={checked}
        disabled={disabled}
        onCheckedChange={onChange}
        aria-label={label}
      />
    </div>
  );
}

// Floating "Layers" panel: per-layer visibility, the choropleth overlay plus
// its color ramp, and the heatmap toggle. Replaces the old toolbar checkboxes.
export function LayerPanel({
  zones,
  routes,
  onOpenShape,
  showSpots,
  setShowSpots,
  showZones,
  setShowZones,
  showRoutes,
  setShowRoutes,
  choropleth,
  setChoropleth,
  hasChoroplethData,
  heatmap,
  setHeatmap,
  heatmapReady,
  rampName,
  setRampName,
  metric,
  onClose,
}: LayerPanelProps) {
  return (
    <div className="layer-panel">
      <div className="layer-panel-top">
        <strong>Layers</strong>
        <button type="button" className="close-btn" onClick={onClose} title="Close layers" aria-label="Close layers">
          ✕
        </button>
      </div>

      <LayerRow label="Spots" checked={showSpots} onChange={setShowSpots} />
      <LayerRow label="Zones" checked={showZones} onChange={setShowZones} />
      <LayerRow label="Routes" checked={showRoutes} onChange={setShowRoutes} />

      <div className="layer-divider" />

      <LayerRow
        label={`Choropleth (${metric === "rating" ? "rating" : "price"})`}
        description={
          hasChoroplethData
            ? "Color zones by value"
            : "Zones have no numeric values to color by"
        }
        checked={choropleth}
        disabled={!hasChoroplethData}
        onChange={setChoropleth}
      />

      {hasChoroplethData && (
        <div className="ramp-picker">
          <div className="ramp-options">
            {RAMP_OPTIONS.map((o) => (
              <button
                key={o.value}
                type="button"
                className={`ramp-btn ${rampName === o.value ? "active" : ""}`}
                onClick={() => setRampName(o.value)}
                title={o.label}
                aria-pressed={rampName === o.value}
              >
                <span className="ramp-swatch" style={{ background: rampGradient(RAMP_BY_NAME[o.value]) }} />
              </button>
            ))}
          </div>
          <span className="ramp-label">
            {metric === "rating" ? "Avg rating" : "Price level"} ramp
          </span>
        </div>
      )}

      <div className="layer-divider" />

      <LayerRow
        label="Heatmap"
        description={
          heatmapReady
            ? "Density heatmap of spot values"
            : "Add spots with a price/rating to color the heatmap"
        }
        checked={heatmap}
        disabled={!heatmapReady}
        onChange={setHeatmap}
      />

      {(zones.length > 0 || routes.length > 0) && (
        <>
          <div className="layer-divider" />
          <div className="layer-shapes">
            <strong className="layer-shapes-title">
              Shapes ({zones.length + routes.length})
            </strong>
            <ul className="shape-list">
              {zones.map((z, i) => (
                <li key={z._id ?? `zone-${i}`}>
                  <button
                    type="button"
                    className="shape-item"
                    onClick={() => onOpenShape("zone", z)}
                    title={`Open ${z.name || "zone"}`}
                  >
                    <span
                      className="shape-item-swatch"
                      style={{ background: z.color || "var(--green)" }}
                      aria-hidden="true"
                    />
                    <span className="shape-item-name">{z.name || "Untitled zone"}</span>
                    <span className="shape-item-kind">
                      {z.shape === "circle" ? "circle" : "polygon"}
                    </span>
                  </button>
                </li>
              ))}
              {routes.map((r, i) => (
                <li key={r._id ?? `route-${i}`}>
                  <button
                    type="button"
                    className="shape-item"
                    onClick={() => onOpenShape("route", r)}
                    title={`Open ${r.name || "route"}`}
                  >
                    <span
                      className="shape-item-swatch shape-item-swatch-line"
                      style={{ background: r.color || "var(--green)" }}
                      aria-hidden="true"
                    />
                    <span className="shape-item-name">{r.name || "Untitled route"}</span>
                    <span className="shape-item-kind">route</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
