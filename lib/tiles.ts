import type { Theme } from "./ThemeContext";

export type MapStyle = "osm" | "satellite" | "dark";

// OpenStreetMap tile server
const OSM_URL = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";

// ESRI World Dark Gray Canvas for dark mode. CARTO's basemaps now answer with
// an "API KEY REQUIRED" placeholder image, so a keyless dark basemap is used.
const ESRI_DARK_URL =
  "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}";

// ESRI World Imagery for satellite view
const SATELLITE_URL =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";

const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const ESRI_ATTRIBUTION =
  "Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics";
const ESRI_DARK_ATTRIBUTION =
  "Tiles &copy; Esri &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap contributors";

export interface TileSet {
  url: string;
  attribution: string;
  subdomains: string;
  maxZoom: number;
}

const LAYERS: Record<MapStyle, { light: string; dark: string | null }> = {
  osm: {
    light: OSM_URL,
    dark: ESRI_DARK_URL, // OSM has no dark variant; use ESRI's dark canvas
  },
  satellite: {
    light: SATELLITE_URL,
    dark: SATELLITE_URL,
  },
  dark: {
    light: ESRI_DARK_URL,
    dark: ESRI_DARK_URL,
  },
};

const ATTRIBUTIONS: Record<MapStyle, string> = {
  osm: OSM_ATTRIBUTION,
  satellite: ESRI_ATTRIBUTION,
  dark: ESRI_DARK_ATTRIBUTION,
};

export function tileLayer(theme: Theme, style: MapStyle = "osm"): TileSet {
  const cfg = LAYERS[style];
  // In dark mode every style resolves to a dark basemap, so the tiles match the
  // panels floating over them. Streets falls back to ESRI's dark canvas, whose
  // attribution then replaces OpenStreetMap's.
  const darkTiles = theme === "dark" && cfg.dark !== null;
  const url = darkTiles ? (cfg.dark as string) : cfg.light;
  return {
    url,
    attribution:
      darkTiles && style === "osm" ? ESRI_DARK_ATTRIBUTION : ATTRIBUTIONS[style],
    subdomains: url.includes("{s}") ? "abc" : "",
    maxZoom: 19,
  };
}

export const MAP_STYLES: { value: MapStyle; label: string }[] = [
  { value: "osm", label: "Streets" },
  { value: "satellite", label: "Satellite" },
  { value: "dark", label: "Dark" },
];