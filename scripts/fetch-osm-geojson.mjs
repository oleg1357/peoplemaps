// Populates the maps from OpenStreetMap (www.openstreetmap.org) once. For each
// map theme it asks Nominatim's public search API for places inside central
// Copenhagen, then writes a GeoJSON file per map to public/osm/<file>.json.
// Import them through Map admin → "Import GeoJSON" (or the admin API), which
// turns every Point into a spot on that map.
//
// OpenStreetMap data © OpenStreetMap contributors, ODbL 1.0
// (https://www.openstreetmap.org/copyright). Nominatim asks for at most one
// request a second: the script waits between the queries.
//
// Run from the repo root: node scripts/fetch-osm-geojson.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "public", "osm");
const USER_AGENT = "PeopleMaps-demo-seed/1.0 (one-off demo data)";
// left,top,right,bottom — central Copenhagen.
const VIEWBOX = "12.50,55.72,12.64,55.64";
const LIMIT = 50;
const TAKE = 40;
// Nominatim asks for at most one request a second, so the script waits.
const PAUSE_MS = 2000;

const MAPS = [
  {
    id: "demo-cph-groceries",
    file: "copenhagen-groceries",
    marker: "🛒",
    color: "#61C67A",
    queries: [{ q: "supermarket" }, { q: "greengrocer" }],
    fallbackName: "Supermarket",
    tags: (x, ex) => [
      x.type === "greengrocer" ? "greengrocer" : "supermarket",
      ...(ex.brand ? [slug(ex.brand)] : []),
    ],
  },
  {
    id: "demo-coffee",
    file: "best-coffee",
    marker: "☕",
    color: "#C99A5B",
    queries: [{ q: "cafe" }],
    fallbackName: "Café",
    // Cafés whose cuisine or name mentions coffee come first.
    prefer: (x, ex) => /coffee|espresso|roastery/i.test(`${ex.cuisine ?? ""} ${x.name ?? ""}`),
    tags: (x, ex) => [
      "coffee",
      ...(ex.cuisine
        ? ex.cuisine
            .toLowerCase()
            .split(/[;,]/)
            .map((c) => slug(c))
            .filter((c) => c && c !== "coffee")
            .slice(0, 2)
        : []),
    ],
  },
  {
    id: "demo-parks",
    file: "hidden-parks",
    marker: "🌳",
    color: "#4BB0E8",
    queries: [{ q: "park" }, { q: "garden" }],
    fallbackName: "Park",
    tags: (x) => [x.type === "garden" ? "garden" : "park"],
  },
  {
    id: "demo-streetfood",
    file: "street-food",
    marker: "🌭",
    color: "#F0AD00",
    queries: [{ q: "street food" }, { q: "marketplace" }],
    fallbackName: "Food market",
    tags: (x) => [x.type === "food_court" ? "food-hall" : "market"],
  },
  {
    id: "demo-water",
    file: "water-fountains",
    marker: "🚰",
    color: "#3BB0A0",
    queries: [{ q: "drinking water" }],
    fallbackName: "Drinking fountain",
    tags: () => ["drinking-water", "refill"],
  },
  {
    id: "demo-late-night",
    file: "late-night",
    marker: "🌙",
    color: "#FF8A3D",
    queries: [{ q: "fast food" }, { q: "pizza" }, { q: "kebab" }],
    fallbackName: "Late-night kitchen",
    // Only places that stay open past midnight, when enough of them exist.
    only: (x, ex) => /24\/7|0[0-5]:\d\d/i.test(ex.opening_hours ?? ""),
    minOnly: 0,
    tags: (x, ex) => [
      "open-late",
      ...(ex.cuisine
        ? ex.cuisine
            .toLowerCase()
            .split(/[;,]/)
            .map((c) => slug(c))
            .filter(Boolean)
            .slice(0, 2)
        : []),
    ],
  },
];

const slug = (value) =>
  String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function search(params) {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  url.searchParams.set("viewbox", VIEWBOX);
  url.searchParams.set("bounded", "1");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("extratags", "1");
  url.searchParams.set("limit", String(LIMIT));
  const res = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
  if (!res.ok) throw new Error(`Nominatim ${res.status} for ${params}`);
  return res.json();
}

// One search, retried once when it comes back empty (Nominatim throttles a
// burst of queries and answers with an empty list instead of an error).
async function searchWithRetry(params) {
  const places = await search(params);
  if (places.length > 0) return places;
  await sleep(4000);
  return search(params);
}

function toSpot(map, place) {
  const ex = place.extratags ?? {};
  const address = place.address ?? {};
  const lat = Number(place.lat);
  const lng = Number(place.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (!place.name && !place.display_name) return null;
  const district =
    address.suburb ?? address.city_district ?? address.borough ?? address.road ?? "";
  const name =
    place.name ||
    [map.fallbackName, district].filter(Boolean).join(" · ") ||
    map.fallbackName;
  const zip = Number(address.postcode);
  const hours = typeof ex.opening_hours === "string" ? ex.opening_hours : "";
  const tip =
    typeof ex.description === "string"
      ? ex.description
      : typeof ex["description:en"] === "string"
        ? ex["description:en"]
        : "";
  const tags = [...new Set(map.tags(place, ex).filter(Boolean))].slice(0, 4);
  return {
    type: "Feature",
    geometry: { type: "Point", coordinates: [lng, lat] },
    properties: {
      name: name.slice(0, 80),
      street: (address.road ?? address.pedestrian ?? address.footway ?? "").slice(0, 120),
      // The demo maps are all Copenhagen ones; Nominatim answers in Danish
      // ("København") or with a district, so the city stays in English.
      city: "Copenhagen",
      zip: Number.isFinite(zip) ? zip : 0,
      status: "open",
      hours: hours.slice(0, 110),
      tags: tags.join(", "),
      tip: tip.slice(0, 280),
      marker: map.marker,
      markerColor: map.color,
      osm: `${place.osm_type}/${place.osm_id}`,
    },
  };
}

mkdirSync(outDir, { recursive: true });

let first = true;
for (const map of MAPS) {
  const found = new Map();
  for (const query of map.queries) {
    if (!first) await sleep(PAUSE_MS);
    first = false;
    const places = await searchWithRetry(query);
    for (const place of places) {
      const key = `${place.osm_type}/${place.osm_id}`;
      if (!found.has(key)) found.set(key, place);
    }
  }
  // The named, preferred places first, then a stable order by name.
  const places = [...found.values()].sort((a, b) => {
    const pa = map.prefer?.(a, a.extratags ?? {}) ? 0 : 1;
    const pb = map.prefer?.(b, b.extratags ?? {}) ? 0 : 1;
    if (pa !== pb) return pa - pb;
    return String(a.name ?? a.display_name).localeCompare(String(b.name ?? b.display_name));
  });
  // Some themes only make sense for a subset (a late-night kitchen has to
  // stay open past midnight); use the subset when it leaves enough places.
  const only = map.only
    ? places.filter((place) => map.only(place, place.extratags ?? {}))
    : [];
  const chosen = map.only && only.length >= (map.minOnly ?? 0) ? only : places;
  const features = chosen
    .slice(0, TAKE)
    .map((place) => toSpot(map, place))
    .filter(Boolean);
  const collection = {
    type: "FeatureCollection",
    name: map.id,
    attribution: "© OpenStreetMap contributors, ODbL 1.0",
    license: "https://opendatacommons.org/licenses/odbl/1-0/",
    source: "https://nominatim.openstreetmap.org",
    features,
  };
  const path = join(outDir, `${map.file}.json`);
  if (features.length === 0) {
    // Keep whatever was there before: an empty answer is a throttled query.
    console.warn(`${map.file}: no results this run, kept the existing file`);
    continue;
  }
  writeFileSync(path, `${JSON.stringify(collection, null, 1)}\n`);
  console.log(`${map.file}: ${features.length} spots`);
}
