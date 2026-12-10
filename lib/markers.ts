import L from "leaflet";
import {
  markerShapeStyle,
  markerWrapClassName,
  type MarkerPreset,
  type MarkerShapeName,
} from "./markers-data";

export * from "./markers-data";

// Leaflet divIcon renderer for a marker (emoji on a colored pin disc, a
// rounded square or a small dot). Icons are cheap to create but
// MapsHomePage caches them per emoji:color:size:shape:selected:status. The
// selected pin (the spot whose details are open) gets a ring, so the panel can
// be matched to its marker after the map flew; a map can also ring each pin
// by its status.
export function makeMarkerDivIcon(
  emoji: string,
  color: string,
  size = 38,
  selected = false,
  shape: MarkerShapeName = "circle",
  status?: "open" | "closed" | "unknown" | null
): L.DivIcon {
  const style = markerShapeStyle(shape, size);
  return L.divIcon({
    className: markerWrapClassName(selected, status),
    html: `<div class="pm-marker pm-marker-${shape}" style="width:${style.size}px;height:${style.size}px;border-radius:${style.radius};background:${color}"><span>${emoji}</span></div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, style.anchorY],
    popupAnchor: [0, -size],
    tooltipAnchor: [0, -(size - 6)],
  });
}

// A zone's name as a small pill on the map (a map creator option), centred
// on the zone's label point. The name is user content, so it is escaped.
export function zoneLabelIcon(name: string): L.DivIcon {
  const safe = name.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string
  );
  return L.divIcon({
    className: "pm-zone-label-wrap",
    html: `<span class="pm-zone-label">${safe}</span>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

export type { MarkerPreset };