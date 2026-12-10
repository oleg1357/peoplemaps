"use client";

import { MAP_STYLES } from "@/lib/tiles";
import type { MapStyle } from "@/lib/tiles";
import {
  IconFit,
  IconLink,
  IconMapMarker,
  IconLayers,
  IconSearch,
} from "../icons";

interface MapToolbarProps {
  searchQuery: string;
  setSearchQuery: (v: string) => void;
  // How many spots the search matches, and its Enter shortcut (open the first).
  matchCount: number;
  onOpenFirstMatch: () => void;
  // "Show every spot": fit the map to the spots the filters leave on it.
  onFitAll: () => void;
  fitDisabled: boolean;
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
  matchCount,
  onOpenFirstMatch,
  onFitAll,
  fitDisabled,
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
      <label
        className="map-search"
        title={
          searchQuery.trim() && matchCount > 0
            ? "Press Enter to open the first match"
            : undefined
        }
      >
        <IconSearch size={15} />
        <input
          id="map-search"
          type="search"
          placeholder="Search spots…"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            onOpenFirstMatch();
          }}
          aria-label="Search spots"
        />
        {searchQuery.trim() && (
          <span
            className={`map-search-count ${matchCount === 0 ? "empty" : ""}`}
            aria-hidden="true"
          >
            {matchCount}
          </span>
        )}
      </label>
      {searchQuery.trim() && (
        <div className="sr-only" role="status">
          {matchCount === 0
            ? "No spots match the search"
            : `${matchCount} ${matchCount === 1 ? "spot matches" : "spots match"}`}
        </div>
      )}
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
        <button
          type="button"
          className="map-ctrl-btn icon"
          onClick={onFitAll}
          disabled={fitDisabled}
          title="Show every spot"
          aria-label="Show every spot"
        >
          <IconFit size={16} />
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
