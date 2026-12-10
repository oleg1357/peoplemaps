"use client";

import { MAP_STYLES } from "@/lib/tiles";
import type { MapStyle } from "@/lib/tiles";
import { IconLink, IconMapMarker, IconLayers, IconSearch } from "../icons";

interface MapToolbarProps {
  searchQuery: string;
  setSearchQuery: (v: string) => void;
  layersOpen: boolean;
  onToggleLayers: () => void;
  mapStyle: MapStyle;
  setMapStyle: (v: MapStyle) => void;
  onCenterOnMe: () => void;
  onCopyView: () => void;
  viewCopied: boolean;
}

// Floating control card at the top left of the map: one search field and a row
// of controls (layers, map style, recenter, share view) so the map itself is
// not buried under a column of separately placed buttons.
export function MapToolbar({
  searchQuery,
  setSearchQuery,
  layersOpen,
  onToggleLayers,
  mapStyle,
  setMapStyle,
  onCenterOnMe,
  onCopyView,
  viewCopied,
}: MapToolbarProps) {
  return (
    <div id="map-controls">
      <label className="map-search">
        <IconSearch size={15} />
        <input
          id="map-search"
          type="search"
          placeholder="Search spots…"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          aria-label="Search spots"
        />
      </label>
      <div className="map-ctrl-row">
        <button
          type="button"
          className={`map-ctrl-btn ${layersOpen ? "active" : ""}`}
          onClick={onToggleLayers}
          title="Show or hide map layers"
          aria-pressed={layersOpen}
        >
          <IconLayers size={15} /> Layers
        </button>
        <select
          id="map-style-select"
          className="map-select"
          value={mapStyle}
          onChange={(e) => setMapStyle(e.target.value as MapStyle)}
          title="Map style"
          aria-label="Map style"
        >
          {MAP_STYLES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="map-ctrl-btn icon"
          onClick={onCenterOnMe}
          title="Center on my location"
          aria-label="Center on my location"
        >
          <IconMapMarker size={16} />
        </button>
        <button
          type="button"
          className="map-ctrl-btn icon"
          onClick={onCopyView}
          title="Copy a link to this map view"
          aria-label="Copy a link to this map view"
        >
          <IconLink size={16} />
        </button>
      </div>
      {viewCopied && <div className="map-ctrl-flash">View link copied</div>}
    </div>
  );
}
