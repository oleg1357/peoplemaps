import { describe, expect, it } from "vitest";
import {
  ROUTE_PROFILES,
  formatDuration,
  isRouteProfile,
  parseRoadRoute,
  roadRouteUrl,
  routeProfileLabel,
} from "./routing";

describe("roadRouteUrl", () => {
  it("asks the profile's OSRM host for the pair in lng,lat order", () => {
    const url = roadRouteUrl([55.6761, 12.5683], [55.683, 12.59], "driving");
    expect(url).toContain("https://routing.openstreetmap.de/routed-car/");
    expect(url).toContain("12.568300,55.676100;12.590000,55.683000");
    expect(url).toContain("geometries=geojson");
    expect(url).toContain("overview=full");
  });

  it("uses the foot and bike hosts for their profiles", () => {
    expect(roadRouteUrl([55, 12], [55, 12], "walking")).toContain("/routed-foot/");
    expect(roadRouteUrl([55, 12], [55, 12], "cycling")).toContain("/routed-bike/");
  });
});

describe("isRouteProfile", () => {
  it("accepts the three profiles only", () => {
    for (const { value } of ROUTE_PROFILES) {
      expect(isRouteProfile(value)).toBe(true);
      expect(routeProfileLabel(value)).toBeTruthy();
    }
    expect(isRouteProfile("flying")).toBe(false);
    expect(isRouteProfile(null)).toBe(false);
  });
});

describe("parseRoadRoute", () => {
  it("reads the line, distance and duration", () => {
    const route = parseRoadRoute({
      code: "Ok",
      routes: [
        {
          distance: 1234.5,
          duration: 330.9,
          geometry: { coordinates: [[12.5, 55.6], [12.51, 55.61], [12.52, 55.62]] },
        },
      ],
    });
    expect(route).not.toBeNull();
    expect(route!.distance).toBe(1235);
    expect(route!.duration).toBe(331);
    expect(route!.points[0]).toEqual([55.6, 12.5]);
    expect(route!.points.length).toBeGreaterThanOrEqual(2);
  });

  it("returns null when the server found no route", () => {
    expect(parseRoadRoute({ code: "NoRoute", routes: [] })).toBeNull();
    expect(parseRoadRoute({ code: "Ok", routes: [] })).toBeNull();
    expect(parseRoadRoute(null)).toBeNull();
    expect(parseRoadRoute("nope")).toBeNull();
  });

  it("skips malformed coordinates and needs two points", () => {
    expect(
      parseRoadRoute({
        code: "Ok",
        routes: [{ distance: 1, duration: 1, geometry: { coordinates: [[12.5, 55.6], "x"] } }],
      })
    ).toBeNull();
    const route = parseRoadRoute({
      code: "Ok",
      routes: [
        {
          distance: 1,
          duration: 1,
          geometry: { coordinates: [[12.5, 55.6], [200, 95], [12.51, 55.61]] },
        },
      ],
    });
    expect(route!.points).toEqual([
      [55.6, 12.5],
      [55.61, 12.51],
    ]);
  });
});

describe("formatDuration", () => {
  it("reads as minutes and hours", () => {
    expect(formatDuration(0)).toBe("< 1 min");
    expect(formatDuration(30)).toBe("< 1 min");
    expect(formatDuration(330.9)).toBe("6 min");
    expect(formatDuration(3600)).toBe("1 h");
    expect(formatDuration(3900)).toBe("1 h 05 min");
    expect(formatDuration(2 * 3600 + 60)).toBe("2 h 01 min");
  });
});
