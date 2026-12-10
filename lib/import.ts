import type { Spot, Zone, Route, GeoPoint, SpotStatus } from "./types";

// GeoJSON import: turns a FeatureCollection (this app's own export, or a file
// drawn in QGIS/geojson.io) into spots (Point), zones (Polygon) and routes
// (LineString). Kept pure so the API route, demo mode and the tests share it.

export const IMPORT_MAX_FEATURES = 500;

export type ImportedSpot = Omit<Spot, "_id" | "createdAt" | "mapId">;
export type ImportedZone = Omit<Zone, "_id" | "createdAt" | "mapId">;
export type ImportedRoute = Omit<Route, "_id" | "createdAt" | "mapId">;

export interface ParsedGeoJson {
  spots: ImportedSpot[];
  zones: ImportedZone[];
  routes: ImportedRoute[];
}

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(props: Json, key: string, max = 120): string {
  const v = props[key];
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

function numberish(props: Json, key: string): number | null {
  const v = props[key];
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

// GeoJSON positions are [lng, lat]; our points are [lat, lng].
function position(value: unknown): GeoPoint | null {
  if (!Array.isArray(value) || value.length < 2) return null;
  const lng = Number(value[0]);
  const lat = Number(value[1]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return [lat, lng];
}

function positions(value: unknown): GeoPoint[] | null {
  if (!Array.isArray(value)) return null;
  const points = value.map(position);
  if (points.some((p) => p === null)) return null;
  return points as GeoPoint[];
}

// A polygon's outer ring, without the closing point GeoJSON repeats.
function ring(value: unknown): GeoPoint[] | null {
  if (!Array.isArray(value) || value.length === 0) return null;
  const points = positions(value[0]);
  if (!points || points.length < 2) return null;
  const first = points[0];
  const last = points[points.length - 1];
  if (first[0] === last[0] && first[1] === last[1]) points.pop();
  return points.length >= 3 ? points : null;
}

function line(value: unknown): GeoPoint[] | null {
  const points = positions(value);
  return points && points.length >= 2 ? points : null;
}

function validStatus(v: string): SpotStatus {
  return v === "closed" || v === "unknown" ? v : "open";
}

function parseSpot(props: Json, point: GeoPoint): ImportedSpot {
  const tags = Array.isArray(props.tags)
    ? props.tags.map((t) => String(t).trim().slice(0, 24)).filter(Boolean).slice(0, 8)
    : text(props, "tags")
        .split(",")
        .map((t) => t.trim().slice(0, 24))
        .filter(Boolean)
        .slice(0, 8);
  const price = numberish(props, "priceLevel");
  return {
    name: text(props, "name") || "Imported spot",
    street: text(props, "street"),
    city: text(props, "city"),
    zip: numberish(props, "zip") ?? 0,
    lat: point[0],
    lng: point[1],
    status: validStatus(text(props, "status", 20)),
    priceLevel:
      price === null ? null : Math.min(3, Math.max(0, Math.round(price))),
    hoursNote: text(props, "hours") || text(props, "hoursNote") || null,
    tags,
    tip: text(props, "tip", 280) || null,
    marker: text(props, "marker", 8) || null,
    markerColor: /^#[0-9a-f]{3,8}$/i.test(text(props, "markerColor", 9))
      ? text(props, "markerColor", 9)
      : null,
  };
}

function parseZone(props: Json, points: GeoPoint[]): ImportedZone {
  const value = numberish(props, "value");
  const count = numberish(props, "value_count") ?? numberish(props, "valueCount");
  return {
    name: text(props, "name") || "Imported zone",
    shape: "polygon",
    points,
    color: /^#[0-9a-f]{3,8}$/i.test(text(props, "color", 9))
      ? text(props, "color", 9)
      : null,
    description: text(props, "description", 300) || null,
    value: value === null ? null : Number(value.toFixed(2)),
    valueCount:
      count === null ? null : Math.min(1_000_000, Math.max(0, Math.round(count))),
  };
}

function parseRoute(props: Json, points: GeoPoint[]): ImportedRoute {
  return {
    name: text(props, "name") || "Imported route",
    points,
    color: /^#[0-9a-f]{3,8}$/i.test(text(props, "color", 9))
      ? text(props, "color", 9)
      : null,
    description: text(props, "description", 300) || null,
  };
}

function parseJson(input: string): unknown {
  try {
    return JSON.parse(input) as unknown;
  } catch {
    return null;
  }
}

export function parseGeoJson(input: unknown): ParsedGeoJson {
  const data = typeof input === "string" ? parseJson(input) : input;
  const features = (() => {
    if (Array.isArray(data)) return data;
    if (!isObject(data)) return [];
    if (data.type === "FeatureCollection" && Array.isArray(data.features)) {
      return data.features;
    }
    if (data.type === "Feature") return [data];
    return [];
  })();

  const parsed: ParsedGeoJson = { spots: [], zones: [], routes: [] };
  // A huge file imports its first features only, so one bad file cannot flood
  // a map (the limits are per kind: spots, zones and routes).
  for (const feature of features.slice(0, IMPORT_MAX_FEATURES)) {
    if (!isObject(feature) || !isObject(feature.geometry)) continue;
    const props = isObject(feature.properties) ? feature.properties : {};
    const geometry = feature.geometry;
    const coordinates = geometry.coordinates;

    if (geometry.type === "Point") {
      const point = position(coordinates);
      if (point) parsed.spots.push(parseSpot(props, point));
      continue;
    }
    if (geometry.type === "Polygon") {
      const points = ring(coordinates);
      if (points) parsed.zones.push(parseZone(props, points));
      continue;
    }
    if (geometry.type === "MultiPolygon") {
      if (!Array.isArray(coordinates)) continue;
      for (const polygon of coordinates) {
        const points = ring(polygon);
        if (points) parsed.zones.push(parseZone(props, points));
      }
      continue;
    }
    if (geometry.type === "LineString") {
      const points = line(coordinates);
      if (points) parsed.routes.push(parseRoute(props, points));
      continue;
    }
    if (geometry.type === "MultiLineString") {
      if (!Array.isArray(coordinates)) continue;
      for (const segment of coordinates) {
        const points = line(segment);
        if (points) parsed.routes.push(parseRoute(props, points));
      }
    }
  }
  return parsed;
}

export function countParsed(parsed: ParsedGeoJson): number {
  return parsed.spots.length + parsed.zones.length + parsed.routes.length;
}
