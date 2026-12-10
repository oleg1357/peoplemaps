"use client";

import { formatDistance, type Units } from "@/lib/geo";
import {
  ROUTE_PROFILES,
  formatDuration,
  type RoadRoute,
  type RouteProfileName,
} from "@/lib/routing";

export interface DirectionsCardProps {
  profile: RouteProfileName;
  setProfile: (p: RouteProfileName) => void;
  // The two endpoints, as picked (a spot's name or a point's coordinates).
  fromLabel: string | null;
  toLabel: string | null;
  route: RoadRoute | null;
  loading: boolean;
  error: string;
  canSave: boolean;
  units: Units;
  onSave: () => void;
  onClear: () => void;
  onClose: () => void;
}

// Automatic road directions between two points: click A, click B (or two
// spots), and the map draws the road route from the public OSRM server. The
// route can be saved on the map, so it stays for everyone.
export function DirectionsCard({
  profile,
  setProfile,
  fromLabel,
  toLabel,
  route,
  loading,
  error,
  canSave,
  units,
  onSave,
  onClear,
  onClose,
}: DirectionsCardProps) {
  const hint = !fromLabel
    ? "Click the map (or a spot) to set A."
    : !toLabel
      ? "Now click the map (or a spot) to set B."
      : loading
        ? "Finding a road route…"
        : route
          ? "Road route ready — save it to keep it on the map."
          : "This point starts a new pair from A.";
  const summary = route
    ? `${formatDistance(route.distance, units)} · ${formatDuration(route.duration)}`
    : null;
  return (
    <div className="measure-card">
      <div className="measure-card-top">
        <strong>Directions</strong>
        <button
          type="button"
          className="close-btn"
          onClick={onClose}
          title="Close directions"
        >
          ✕
        </button>
      </div>
      <span className="measure-hint">{hint}</span>
      <div className="direction-picks">
        <span className={`direction-pick${fromLabel ? " set" : ""}`}>
          <b>A</b>
          {fromLabel ?? "Pick a point on the map"}
        </span>
        <span className={`direction-pick${toLabel ? " set" : ""}`}>
          <b>B</b>
          {toLabel ?? "Pick a second point"}
        </span>
      </div>
      <div className="measure-units">
        {ROUTE_PROFILES.map((p) => (
          <button
            key={p.value}
            type="button"
            className={`unit-btn ${profile === p.value ? "active" : ""}`}
            onClick={() => setProfile(p.value)}
          >
            {p.label}
          </button>
        ))}
      </div>
      <div className={`measure-result${summary ? "" : " empty"}`}>
        {summary ?? (loading ? "…" : "—")}
      </div>
      <div className="measure-tools">
        <button
          type="button"
          className="link-btn"
          onClick={onClear}
          disabled={!fromLabel && !toLabel}
        >
          Clear
        </button>
        {canSave && (
          <button type="button" className="save-meas-btn" onClick={onSave}>
            Save as route
          </button>
        )}
      </div>
      {error && <span className="measure-error">{error}</span>}
    </div>
  );
}
