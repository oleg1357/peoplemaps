// Small geodesy helpers for measurement tools. No external library — these are
// thin wrappers over the haversine formula and the spherical-excess polygon
// area algorithm. Accurate enough for interactive map measuring (meters/m²).

export type LatLng = [number, number];

const EARTH_RADIUS_M = 6371008.8; // mean Earth radius (meters)

// Great-circle distance between two [lat, lng] points in meters.
export function haversineDistance(a: LatLng, b: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

// Mean of a ring's points — where a zone's label sits. A plain average is
// accurate enough for a label (not for measuring the area).
export function centroid(points: LatLng[]): LatLng | null {
  if (points.length === 0) return null;
  let lat = 0;
  let lng = 0;
  for (const [a, b] of points) {
    lat += a;
    lng += b;
  }
  return [lat / points.length, lng / points.length];
}

// Total length of a polyline of [lat, lng] points in meters. 0 when fewer
// than two points.
export function polylineLength(points: LatLng[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += haversineDistance(points[i - 1], points[i]);
  }
  return total;
}

// Spherical area of a closed polygon, using the same ring-area formula as
// Turf (`Σ Δλ · (2 + sin φ1 + sin φ2) · R² / 2`). The previous l'Huilier-style
// form returned 0 for any rectangle aligned with the map (Δlng = 0 on the
// horizontal edges and Δlog(tan) = 0 on the vertical ones), which is exactly
// how most hand-drawn shapes are drawn. Longitude steps are wrapped to
// (-180, 180] so a ring can cross the antimeridian.
// @see https://github.com/Turfjs/turf/blob/master/packages/turf-area/index.ts
export function polygonArea(points: LatLng[]): number {
  // A ring that repeats its first point back is the same ring.
  const ring =
    points.length > 3 &&
    points[0][0] === points[points.length - 1][0] &&
    points[0][1] === points[points.length - 1][1]
      ? points.slice(0, -1)
      : points;
  const n = ring.length;
  if (n < 3) return 0;
  const toRad = (deg: number) => (deg * Math.PI) / 180;

  let acc = 0;
  for (let i = 0; i < n; i++) {
    const [lat1, lng1] = ring[i];
    const [lat2, lng2] = ring[(i + 1) % n];
    // Shortest longitude step, so rings that cross ±180 still add up.
    let dLng = lng2 - lng1;
    if (dLng > 180) dLng -= 360;
    if (dLng < -180) dLng += 360;
    acc += toRad(dLng) * (2 + Math.sin(toRad(lat1)) + Math.sin(toRad(lat2)));
  }

  const areaM2 = Math.abs((acc * EARTH_RADIUS_M * EARTH_RADIUS_M) / 2);
  // Guard against huge values from degenerate/self-crossing input.
  return Number.isFinite(areaM2) && areaM2 < 4 * Math.PI * EARTH_RADIUS_M ** 2
    ? areaM2
    : 0;
}

// Human-readable distance. Metric shows meters/kilometers; imperial shows
// feet/miles (Feet under 1000 ft, else miles with 1 decimal).
export type Units = "metric" | "imperial";

export function formatDistance(meters: number, units: Units = "metric"): string {
  if (units === "imperial") {
    const feet = meters * 3.28084;
    if (feet < 1000) return `${Math.round(feet)} ft`;
    return `${(feet / 5280).toFixed(2)} mi`;
  }
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

// Human-readable area. Metric shows m²/hectares/km²; imperial shows ft²/acres.
export function formatArea(
  squareMeters: number,
  units: Units = "metric"
): string {
  if (units === "imperial") {
    const sqFt = squareMeters * 10.76391;
    if (sqFt < 43_560) return `${Math.round(sqFt)} ft²`;
    return `${(sqFt / 43_560).toFixed(2)} ac`;
  }
  if (squareMeters < 10_000) {
    return `${Math.round(squareMeters)} m²`;
  }
  if (squareMeters < 1_000_000) {
    return `${(squareMeters / 10_000).toFixed(2)} ha`;
  }
  return `${(squareMeters / 1_000_000).toFixed(2)} km²`;
}

// Midpoint (simple average) between two points — good for placing segment
// labels on the map.
export function segmentMidpoint(a: LatLng, b: LatLng): LatLng {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}

// ---- Point containment (for auto-aggregating zone values from spots) ----

// Ray-casting point-in-polygon test on [lat, lng] vertices (assumes the
// polygon edges follow latitude/longitude — fine at map scale).
export function pointInPolygon(
  point: LatLng,
  polygon: LatLng[]
): boolean {
  const [lat, lng] = point;
  let inside = false;
  let j = polygon.length - 1;
  for (let i = 0; i < polygon.length; i++) {
    const [latI, lngI] = polygon[i];
    const [latJ, lngJ] = polygon[j];
    const intersect =
      lngI > lng !== lngJ > lng &&
      lat < ((latJ - latI) * (lng - lngI)) / (lngJ - lngI || 1e-12) + latI;
    if (intersect) inside = !inside;
    j = i;
  }
  return inside;
}

// Point inside a [lat, lng] center + radius-in-meters circle.
export function pointInCircle(
  point: LatLng,
  center: LatLng,
  radiusM: number
): boolean {
  return haversineDistance(point, center) <= radiusM;
}

// Whether a spot-like point falls inside a zone (polygon via `points` or
// circle via `center`+`radius`). Zone shape is inferred from the same fields
// the renderer uses, so this stays consistent with what's drawn on the map.
export function latLngInZone(
  point: LatLng,
  zone: { points?: LatLng[]; center?: LatLng; radius?: number }
): boolean {
  if (zone.center && typeof zone.radius === "number" && zone.radius > 0) {
    return pointInCircle(point, zone.center, zone.radius);
  }
  if (zone.points && zone.points.length >= 3) {
    return pointInPolygon(point, zone.points);
  }
  return false;
}

// ---- Auto-aggregation (zone value + trust count from contained spots) ----

export type ChoroplethMetric = "priceLevel" | "rating";

// For every zone, count the spots inside it and average the chosen metric:
//  - "priceLevel": averages the spot's `priceLevel` (0-3 where present).
//  - "rating": averages the average review score per spot (from `reviewScores`,
//    a pre-built spotId → average-score map).
// Zones without any contributing spot get no value (undefined), so the map
// shows them in the neutral/missing color rather than inventing a signal.
// Returns Map<zoneId, { value: number; count: number }>.
interface ZoneGeometry {
  _id?: string;
  points?: LatLng[];
  center?: LatLng;
  radius?: number;
}

export function aggregateZoneValues(
  zones: ZoneGeometry[],
  spots: { _id?: string; lat: number; lng: number; priceLevel?: number | null }[],
  reviewScores: Map<string, number>,
  metric: ChoroplethMetric
): Map<string, { value: number; count: number }> {
  const out = new Map<string, { value: number; count: number }>();
  for (const zone of zones) {
    if (!zone._id) continue;
    let sum = 0;
    let count = 0;
    for (const spot of spots) {
      const pt: LatLng = [spot.lat, spot.lng];
      if (!latLngInZone(pt, zone)) continue;
      if (metric === "priceLevel") {
        if (typeof spot.priceLevel === "number" && Number.isFinite(spot.priceLevel)) {
          sum += spot.priceLevel;
          count += 1;
        }
      } else {
        const avg = reviewScores.get(spot._id ?? "");
        if (typeof avg === "number" && Number.isFinite(avg)) {
          sum += avg;
          count += 1;
        }
      }
    }
    if (count > 0) out.set(zone._id, { value: sum / count, count });
  }
  return out;
}

// Averaged review score per spot, for the "rating" metric.
export function averageReviewScoreBySpot(
  reviews: { spotId: string; score: number }[]
): Map<string, number> {
  const sums = new Map<string, { total: number; count: number }>();
  for (const r of reviews) {
    if (!Number.isFinite(r.score)) continue;
    const cur = sums.get(r.spotId) ?? { total: 0, count: 0 };
    cur.total += r.score;
    cur.count += 1;
    sums.set(r.spotId, cur);
  }
  const out = new Map<string, number>();
  for (const [id, v] of sums) {
    if (v.count > 0) out.set(id, v.total / v.count);
  }
  return out;
}

// ---- Shape validation, simplification and snapping ----

// Heading from `a` to `b` in degrees clockwise from north (0-360).
export function bearing(a: LatLng, b: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);
  const dLng = toRad(b[1] - a[1]);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

// Ground metres per map pixel at a latitude and zoom (Web Mercator).
export function metersPerPixel(lat: number, zoom: number): number {
  return (156543.03392 * Math.cos((lat * Math.PI) / 180)) / Math.pow(2, zoom);
}

// Do two segments properly cross? Shared endpoints and touching ends don't
// count, so the neighbouring edges of one outline never look like a crossing.
export function segmentsCross(
  a: LatLng,
  b: LatLng,
  c: LatLng,
  d: LatLng
): boolean {
  const same = (p: LatLng, q: LatLng) => p[0] === q[0] && p[1] === q[1];
  if (same(a, c) || same(a, d) || same(b, c) || same(b, d)) return false;
  const orient = (p: LatLng, q: LatLng, r: LatLng) =>
    (q[1] - p[1]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[1] - p[1]);
  const d1 = orient(c, d, a);
  const d2 = orient(c, d, b);
  const d3 = orient(a, b, c);
  const d4 = orient(a, b, d);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) &&
    ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

// Does this outline cross itself? A bowtie would otherwise cancel its own
// area out to ~0 m² while looking like a perfectly good shape on the map.
export function polygonSelfIntersects(points: LatLng[]): boolean {
  const n = points.length;
  if (n < 4) return false;
  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    for (let j = i + 1; j < n; j++) {
      // Skip the edge itself and the two edges that share a vertex with it.
      if (j === i) continue;
      if ((j + 1) % n === i) continue;
      if (j === (i + 1) % n) continue;
      const c = points[j];
      const d = points[(j + 1) % n];
      if (segmentsCross(a, b, c, d)) return true;
    }
  }
  return false;
}

// Drop consecutive duplicate points (a double-click while drawing).
export function dedupePoints(points: LatLng[]): LatLng[] {
  const out: LatLng[] = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (last && last[0] === p[0] && last[1] === p[1]) continue;
    out.push(p);
  }
  return out;
}

// Douglas-Peucker on a polyline, with the tolerance measured in ground metres.
// Dense shapes (hundreds of clicks) are stored as a handful of points instead.
export function simplifyPath(points: LatLng[], toleranceM = 1.5): LatLng[] {
  if (points.length <= 2 || !(toleranceM > 0)) return points.slice();
  const keep = new Array<boolean>(points.length).fill(false);
  keep[0] = true;
  keep[points.length - 1] = true;

  const distanceToSegment = (p: LatLng, a: LatLng, b: LatLng): number => {
    // Project onto the straight line in a local metric approximation.
    const kx = Math.cos((a[0] * Math.PI) / 180);
    const ax = a[1] * kx;
    const ay = a[0];
    const bx = b[1] * kx;
    const by = b[0];
    const px = p[1] * kx;
    const py = p[0];
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
    const nx = ax + t * dx;
    const ny = ay + t * dy;
    const dDeg = Math.hypot(px - nx, py - ny);
    return (dDeg * Math.PI * EARTH_RADIUS_M) / 180;
  };

  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length > 0) {
    const [first, last] = stack.pop()!;
    let best = -1;
    let bestD = toleranceM;
    for (let i = first + 1; i < last; i++) {
      const d = distanceToSegment(points[i], points[first], points[last]);
      if (d > bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best !== -1) {
      keep[best] = true;
      stack.push([first, best], [best, last]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

// Nearest of the given points to `p`, when it is within `maxMeters`. Used to
// snap a new vertex onto a spot or an existing shape's corner.
export function snapTo(
  p: LatLng,
  points: LatLng[],
  maxMeters: number
): LatLng | null {
  let best: LatLng | null = null;
  let bestD = maxMeters;
  for (const q of points) {
    const d = haversineDistance(p, q);
    if (d <= bestD) {
      bestD = d;
      best = q;
    }
  }
  return best;
}

// Shape validation shared by the map UI and the API routes. Returns an error
// message, or null when the shape is fine to save.
export function validateShape(
  kind: "polygon" | "route",
  points: LatLng[]
): string | null {
  const pts = dedupePoints(points);
  if (kind === "route") {
    if (pts.length < 2) return "Click at least 2 points to draw the route.";
  } else {
    if (pts.length < 3) return "Click at least 3 points to close the zone.";
    if (polygonSelfIntersects(pts)) {
      return "This outline crosses itself — remove the crossing point.";
    }
    const area = polygonArea(pts);
    if (area < 100) return "This outline is too small to save as a zone.";
    if (area > 1e10) return "This outline is too large to save as a zone.";
  }
  return null;
}

// Zones that contain any of the same spots as `candidate` (so a spot inside
// both would count in each of their averages).
export function overlappingZones(
  zones: (ZoneGeometry & { _id?: string })[],
  candidate: ZoneGeometry,
  spots: { lat: number; lng: number }[]
): number {
  let overlaps = 0;
  for (const spot of spots) {
    const pt: LatLng = [spot.lat, spot.lng];
    if (!latLngInZone(pt, candidate)) continue;
    for (const zone of zones) {
      if (zone._id && candidate._id && zone._id === candidate._id) continue;
      if (latLngInZone(pt, zone)) {
        overlaps += 1;
        break;
      }
    }
  }
  return overlaps;
}
