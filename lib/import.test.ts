import { describe, expect, it } from "vitest";
import { IMPORT_MAX_FEATURES, countParsed, parseGeoJson } from "./import";

const collection = (features: unknown[]) => ({
  type: "FeatureCollection",
  features,
});

const feature = (type: string, coordinates: unknown, properties: unknown = {}) => ({
  type: "Feature",
  geometry: { type, coordinates },
  properties,
});

describe("parseGeoJson", () => {
  it("reads a point as a spot, swapping GeoJSON's lng,lat to lat,lng", () => {
    const parsed = parseGeoJson(
      collection([
        feature("Point", [12.5, 55.6], {
          name: "Café",
          street: "Nørrebrogade 1",
          city: "Copenhagen",
          zip: 2200,
          status: "closed",
          priceLevel: 2,
          hours: "Daily 08–18",
          tags: "coffee, buns",
          tip: "Go early",
          marker: "☕",
          markerColor: "#C99A5B",
        }),
      ])
    );

    expect(parsed.spots).toHaveLength(1);
    expect(parsed.spots[0]).toMatchObject({
      name: "Café",
      lat: 55.6,
      lng: 12.5,
      status: "closed",
      priceLevel: 2,
      hoursNote: "Daily 08–18",
      tags: ["coffee", "buns"],
      markerColor: "#C99A5B",
    });
  });

  it("takes a polygon's outer ring without the closing point", () => {
    const parsed = parseGeoJson(
      collection([
        feature(
          "Polygon",
          [
            [
              [12.5, 55.6],
              [12.6, 55.6],
              [12.6, 55.7],
              [12.5, 55.6],
            ],
          ],
          { name: "Block", value: 1.456, value_count: 12 }
        ),
      ])
    );

    expect(parsed.zones).toHaveLength(1);
    expect(parsed.zones[0].points).toEqual([
      [55.6, 12.5],
      [55.6, 12.6],
      [55.7, 12.6],
    ]);
    expect(parsed.zones[0].shape).toBe("polygon");
    expect(parsed.zones[0].value).toBe(1.46);
    expect(parsed.zones[0].valueCount).toBe(12);
  });

  it("reads a line string as a route", () => {
    const parsed = parseGeoJson(
      collection([
        feature("LineString", [[12.5, 55.6], [12.6, 55.7]], { name: "Crawl" }),
      ])
    );

    expect(parsed.routes).toHaveLength(1);
    expect(parsed.routes[0]).toMatchObject({ name: "Crawl" });
    expect(parsed.routes[0].points).toEqual([
      [55.6, 12.5],
      [55.7, 12.6],
    ]);
  });

  it("splits the parts of a multi-polygon into one zone each", () => {
    const square = (x: number) => [
      [
        [x, 55.6],
        [x + 0.1, 55.6],
        [x + 0.1, 55.7],
        [x, 55.6],
      ],
    ];
    const parsed = parseGeoJson(
      collection([feature("MultiPolygon", [square(12.5), square(12.7)])])
    );

    expect(parsed.zones).toHaveLength(2);
    expect(countParsed(parsed)).toBe(2);
  });

  it("skips features it cannot use instead of throwing", () => {
    const parsed = parseGeoJson(
      collection([
        feature("Point", [500, 500]),
        feature("Point", ["a", "b"]),
        feature("Polygon", [[[12.5, 55.6], [12.6, 55.6]]]),
        feature("LineString", [[12.5, 55.6]]),
        { type: "Feature", geometry: null, properties: {} },
        "nonsense",
      ])
    );

    expect(countParsed(parsed)).toBe(0);
  });

  it("reads a bare Feature and a JSON string too", () => {
    const text = JSON.stringify(
      feature("Point", [12.5, 55.6], { name: "One" })
    );
    expect(parseGeoJson(text).spots).toHaveLength(1);
    expect(parseGeoJson(JSON.parse(text)).spots[0].name).toBe("One");
  });

  it("returns nothing for text that is not GeoJSON", () => {
    expect(countParsed(parseGeoJson("not json"))).toBe(0);
    expect(countParsed(parseGeoJson(null))).toBe(0);
    expect(countParsed(parseGeoJson({ type: "FeatureCollection" }))).toBe(0);
  });

  it("defaults missing spot fields rather than leaving them undefined", () => {
    const parsed = parseGeoJson(collection([feature("Point", [12.5, 55.6])]));
    expect(parsed.spots[0]).toMatchObject({
      name: "Imported spot",
      status: "open",
      priceLevel: null,
      tags: [],
      marker: null,
      markerColor: null,
    });
  });

  it(`stops after ${IMPORT_MAX_FEATURES} features`, () => {
    const features = Array.from({ length: IMPORT_MAX_FEATURES + 10 }, (_, i) =>
      feature("Point", [12.5, 55.6], { name: `Spot ${i}` })
    );
    expect(parseGeoJson(collection(features)).spots).toHaveLength(
      IMPORT_MAX_FEATURES
    );
  });
});
