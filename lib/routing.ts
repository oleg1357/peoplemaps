import { simplifyPath } from "./geo";
import type { GeoPoint } from "./types";

// Automatic road routing between two points, from the public OSRM servers
// (routing.openstreetmap.de — OpenStreetMap data © OpenStreetMap contributors,
// ODbL 1.0). The directions tool asks for a road route, draws it and can save
// it as a route on the map; a map creator picks the default profile.

export type RouteProfileName = "driving" | "walking" | "cycling";

export const ROUTE_PROFILES: { value: RouteProfileName; label: string }[] = [
  { value: "driving", label: "Drive" },
  { value: "walking", label: "Walk" },
  { value: "cycling", label: "Cycle" },
];

export function isRouteProfile(value: unknown): value is RouteProfileName {
  return value === "driving" || value === "walking" || value === "cycling";
}

export function routeProfileLabel(profile: RouteProfileName): string {
  return ROUTE_PROFILES.find((p) => p.value === profile)?.label ?? "Drive";
}

// One OSRM host per profile: the server's own profile is fixed by the host,
// while the request path keeps OSRM's "driving" segment (that is the documented
// form for the car, foot and bike servers alike).
const HOSTS: Record<RouteProfileName, string> = {
  driving: "https://routing.openstreetmap.de/routed-car",
  walking: "https://routing.openstreetmap.de/routed-foot",
  cycling: "https://routing.openstreetmap.de/routed-bike",
};

// The OSRM route URL for a pair of [lat, lng] points (OSRM takes lng,lat).
export function roadRouteUrl(
  from: GeoPoint,
  to: GeoPoint,
  profile: RouteProfileName
): string {
  const host = HOSTS[profile] ?? HOSTS.driving;
  const pair = `${from[1].toFixed(6)},${from[0].toFixed(6)};${to[1].toFixed(6)},${to[0].toFixed(6)}`;
  return `${host}/route/v1/driving/${pair}?overview=full&geometries=geojson&steps=false`;
}

export interface RoadRoute {
  points: GeoPoint[]; // [lat, lng], along the roads
  distance: number; // metres
  duration: number; // seconds
}

// Reads an OSRM response: the road line plus its distance and time. Null when
// the server found no route. The line is simplified to ~2 m, so a long trip
// stays a few hundred points rather than thousands.
export function parseRoadRoute(data: unknown): RoadRoute | null {
  if (!data || typeof data !== "object") return null;
  const body = data as { code?: unknown; routes?: unknown };
  if (body.code !== "Ok" || !Array.isArray(body.routes) || body.routes.length === 0) {
    return null;
  }
  const route = body.routes[0] as {
    distance?: unknown;
    duration?: unknown;
    geometry?: { coordinates?: unknown };
  };
  const coordinates = route?.geometry?.coordinates;
  if (!Array.isArray(coordinates)) return null;
  const points: GeoPoint[] = [];
  for (const pair of coordinates) {
    if (!Array.isArray(pair) || pair.length < 2) continue;
    const lng = Number(pair[0]);
    const lat = Number(pair[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) continue;
    points.push([lat, lng]);
  }
  if (points.length < 2) return null;
  const distance = Number(route.distance);
  const duration = Number(route.duration);
  return {
    points: simplifyPath(points, 2),
    distance: Number.isFinite(distance) ? Math.round(distance) : 0,
    duration: Number.isFinite(duration) ? Math.round(duration) : 0,
  };
}

// "6 min" / "1 h 05 min" — the duration of a road route.
export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 60) return "< 1 min";
  const mins = Math.round(seconds / 60);
  if (mins < 60) return `${mins} min`;
  const hours = Math.floor(mins / 60);
  const rest = mins % 60;
  return rest ? `${hours} h ${String(rest).padStart(2, "0")} min` : `${hours} h`;
}

// Asks the public OSRM server for a road route. Throws a readable message:
// the directions card shows it, and a visitor can pick another endpoint.
export async function fetchRoadRoute(
  from: GeoPoint,
  to: GeoPoint,
  profile: RouteProfileName,
  signal?: AbortSignal
): Promise<RoadRoute> {
  let res: Response;
  try {
    res = await fetch(roadRouteUrl(from, to, profile), { signal });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new Error("The routing service is unreachable right now.");
  }
  if (!res.ok) {
    throw new Error("The routing service is not available right now.");
  }
  const route = parseRoadRoute(await res.json().catch(() => null));
  if (!route) {
    throw new Error("There is no road route between those points.");
  }
  return route;
}
