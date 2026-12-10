import { describe, expect, it } from "vitest";
import {
  aggregateZoneValues,
  bearing,
  centroid,
  dedupePoints,
  formatArea,
  formatDistance,
  haversineDistance,
  latLngInZone,
  metersPerPixel,
  overlappingZones,
  pointInCircle,
  pointInPolygon,
  polygonArea,
  polygonSelfIntersects,
  polylineLength,
  simplifyPath,
  snapTo,
  validateShape,
} from "./geo";

type P = [number, number];

// A ~1 km × 0.93 km box around Copenhagen (0.009° lat, 0.0146° lng at 55.67°).
const square: P[] = [
  [55.67, 12.56],
  [55.679, 12.56],
  [55.679, 12.5746],
  [55.67, 12.5746],
];
const centre: P = [55.6761, 12.5683];

describe("point in polygon", () => {
  it("finds a point inside and rejects one outside", () => {
    expect(pointInPolygon([55.6745, 12.5673], square)).toBe(true);
    expect(pointInPolygon([55.685, 12.5673], square)).toBe(false);
    expect(pointInPolygon([55.6745, 12.55], square)).toBe(false);
  });

  it("contains nothing when the outline is too short", () => {
    expect(pointInPolygon(centre, square.slice(0, 2))).toBe(false);
  });
});

describe("point in circle", () => {
  it("uses the radius in metres", () => {
    expect(pointInCircle([55.6801, 12.5683], centre, 1000)).toBe(true);
    expect(pointInCircle([55.6901, 12.5683], centre, 1000)).toBe(false);
  });

  it("only holds the centre when the radius is 0", () => {
    expect(pointInCircle(centre, centre, 0)).toBe(true);
    expect(pointInCircle([55.67611, 12.5683], centre, 0)).toBe(false);
  });
});

describe("latLngInZone", () => {
  it("dispatches on the shape", () => {
    expect(latLngInZone([55.6801, 12.5683], { center: centre, radius: 1000 })).toBe(true);
    expect(latLngInZone([55.6745, 12.5673], { points: square })).toBe(true);
    expect(
      latLngInZone([55.6745, 12.5673], { points: square, center: centre, radius: 1 })
    ).toBe(false);
    expect(latLngInZone(centre, {})).toBe(false);
  });
});

describe("aggregateZoneValues", () => {
  const spots = [
    { _id: "a", lat: 55.6745, lng: 12.5673, priceLevel: 1 },
    { _id: "b", lat: 55.6749, lng: 12.566, priceLevel: 3 },
    { _id: "c", lat: 55.69, lng: 12.5673, priceLevel: 2 }, // outside both
  ];
  const reviews = new Map([
    ["a", 5],
    ["b", 4],
    ["c", 1],
  ]);

  it("averages price level for both shapes and skips empty zones", () => {
    const agg = aggregateZoneValues(
      [
        { _id: "poly", points: square },
        { _id: "circ", center: centre, radius: 1000 },
        { _id: "empty", points: [[55.0, 12.0], [55.0001, 12.0002], [55.0002, 12.0]] },
      ],
      spots,
      reviews,
      "priceLevel"
    );
    expect(agg.get("poly")).toEqual({ value: 2, count: 2 });
    expect(agg.get("circ")).toEqual({ value: 2, count: 2 });
    expect(agg.has("empty")).toBe(false);
  });

  it("averages review scores for the rating metric", () => {
    const agg = aggregateZoneValues(
      [{ _id: "circ", center: centre, radius: 1000 }],
      spots,
      reviews,
      "rating"
    );
    expect(agg.get("circ")).toEqual({ value: 4.5, count: 2 });
  });
});

describe("overlappingZones", () => {
  it("counts the spots of a new zone that already sit in another zone", () => {
    const spots = [
      { lat: 55.6745, lng: 12.5673 },
      { lat: 55.6749, lng: 12.566 },
      { lat: 55.69, lng: 12.5673 },
    ];
    const existing = [{ _id: "old", points: square }];
    // A circle overlapping the square holds the two spots inside it.
    expect(overlappingZones(existing, { _id: "new", center: centre, radius: 1000 }, spots)).toBe(2);
    // The zone's own id is skipped.
    expect(overlappingZones([{ _id: "new", points: square }], { _id: "new", center: centre, radius: 1000 }, spots)).toBe(0);
  });
});

describe("polygon area", () => {
  it("measures a map-aligned box (~0.92 km²)", () => {
    expect(polygonArea(square) / 1e6).toBeCloseTo(0.92, 1);
  });

  it("returns 0 for fewer than 3 points", () => {
    expect(polygonArea(square.slice(0, 2))).toBe(0);
  });

  it("treats a repeated closing point as the same ring", () => {
    expect(polygonArea([...square, square[0]])).toBeCloseTo(polygonArea(square), 0);
  });

  it("adds up rings that cross the antimeridian", () => {
    const area = polygonArea([
      [10, 179.9],
      [10.1, 179.9],
      [10.1, -179.9],
      [10, -179.9],
    ]);
    expect(area / 1e6).toBeGreaterThan(200);
    expect(area / 1e6).toBeLessThan(300);
  });
});

describe("distances", () => {
  it("measures a polyline and ignores a single point", () => {
    const route: P[] = [
      [55.6846, 12.5341],
      [55.6915, 12.5271],
      [55.6942, 12.5526],
      [55.6819, 12.5841],
    ];
    expect(polylineLength(route) / 1000).toBeCloseTo(4.91, 1);
    expect(polylineLength([route[0]])).toBe(0);
  });

  it("matches a known city pair (Copenhagen–Aarhus ≈ 157 km)", () => {
    const d = haversineDistance([55.6761, 12.5683], [56.1629, 10.2039]);
    expect(d / 1000).toBeGreaterThan(145);
    expect(d / 1000).toBeLessThan(170);
  });

  it("formats metres, kilometres, feet and miles", () => {
    expect(formatDistance(120)).toBe("120 m");
    expect(formatDistance(1500)).toBe("1.5 km");
    expect(formatDistance(300, "imperial")).toBe("984 ft");
    expect(formatArea(5000)).toBe("5000 m²");
    expect(formatArea(930000)).toBe("93.00 ha");
    expect(formatArea(1_200_000)).toBe("1.20 km²");
  });

  it("gives a compass bearing in degrees", () => {
    expect(Math.round(bearing([0, 0], [1, 0]))).toBe(0);
    expect(Math.round(bearing([0, 0], [0, 1]))).toBe(90);
    expect(Math.round(bearing([0, 0], [-1, 0]))).toBe(180);
  });
});

describe("segments crossing", () => {
  it("flags a self-crossing outline and not a plain ring", () => {
    expect(polygonSelfIntersects(square)).toBe(false);
    expect(
      polygonSelfIntersects([
        [55.0, 12.0],
        [55.1, 12.1],
        [55.0, 12.1],
        [55.1, 12.0],
      ])
    ).toBe(true);
  });
});

describe("validateShape", () => {
  it("rejects short, crossing and tiny outlines", () => {
    expect(validateShape("polygon", square.slice(0, 2))).toMatch(/3 points/);
    expect(
      validateShape("polygon", [
        [55.0, 12.0],
        [55.1, 12.1],
        [55.0, 12.1],
        [55.1, 12.0],
      ])
    ).toMatch(/crosses itself/);
    expect(
      validateShape("polygon", [
        [55, 12],
        [55.0001, 12],
        [55.0001, 12.0001],
      ])
    ).toMatch(/too small/);
  });

  it("accepts a normal box and a 2-point route", () => {
    expect(validateShape("polygon", square)).toBeNull();
    expect(validateShape("route", square.slice(0, 2))).toBeNull();
    expect(validateShape("route", square.slice(0, 1))).toMatch(/2 points/);
  });
});

describe("snapping", () => {
  it("snaps to the nearest point within the radius and leaves the rest", () => {
    const near = snapTo([55.6791, 12.5601], square, 50);
    expect(near).toEqual([55.679, 12.56]);
    expect(snapTo([55.685, 12.5683], square, 50)).toBeNull();
  });

  it("scales metres per pixel with the zoom and the latitude", () => {
    const at12 = metersPerPixel(55.67, 12);
    expect(at12).toBeGreaterThan(20);
    expect(at12).toBeLessThan(45);
    expect(metersPerPixel(55.67, 13)).toBeCloseTo(at12 / 2, 5);
    expect(metersPerPixel(0, 12)).toBeGreaterThan(metersPerPixel(60, 12));
  });
});

describe("simplifyPath", () => {
  it("keeps the end points and drops points on a straight line", () => {
    const line: P[] = [
      [55, 12],
      [55.001, 12],
      [55.002, 12],
      [55.003, 12],
    ];
    expect(simplifyPath(line, 1)).toEqual([
      [55, 12],
      [55.003, 12],
    ]);
  });

  it("keeps a corner that matters", () => {
    const corner: P[] = [
      [55, 12],
      [55.01, 12],
      [55.01, 12.01],
    ];
    expect(simplifyPath(corner, 1)).toHaveLength(3);
  });

  it("dedupes repeated clicks", () => {
    expect(dedupePoints([square[0], square[0], square[1], square[1]])).toEqual([
      square[0],
      square[1],
    ]);
  });
});

describe("centroid", () => {
  it("averages a ring, and has nothing for an empty one", () => {
    expect(centroid([[55, 12], [55.2, 12], [55.2, 12.4], [55, 12.4]])).toEqual([
      55.1, 12.2,
    ]);
    expect(centroid([])).toBeNull();
  });
});
