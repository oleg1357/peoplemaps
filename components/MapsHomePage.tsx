"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MapContainer, TileLayer, Marker, Tooltip, useMap, Polygon, Polyline, Circle, CircleMarker, ZoomControl } from "react-leaflet";
import MarkerClusterGroup from "react-leaflet-markercluster";
import L from "leaflet";
import { useTheme } from "@/lib/ThemeContext";
import { useAuth } from "@/lib/AuthContext";
import { useMapData } from "@/lib/MapContext";
import { tileLayer } from "@/lib/tiles";
import type { MapStyle } from "@/lib/tiles";
import type { Spot, SpotStatus } from "@/lib/types";
import type { Route } from "@/lib/types";
import type { Zone } from "@/lib/types";
import {
  valueToColor,
  RAMP_BY_NAME,
  type ChoroplethRampName,
} from "@/lib/choropleth";
import {
  polylineLength,
  polygonArea,
  formatDistance,
  formatArea,
  type Units,
  aggregateZoneValues,
  segmentMidpoint,
  haversineDistance,
  bearing,
  metersPerPixel,
  snapTo,
  validateShape,
  dedupePoints,
  simplifyPath,
  overlappingZones,
  centroid,
} from "@/lib/geo";
import { formatDuration, routeProfileLabel } from "@/lib/routing";
import type { RoadRoute, RouteProfileName } from "@/lib/routing";
import {
  addReview,
  fetchRoadRoute,
  updateReview,
  deleteReview,
  setStatus,
  toggleHelpfulReview,
  addComment,
  deleteComment,
  addSpotPhoto,
  fetchPhotos,
  deleteSpot,
  updateOwnSpot,
  verifySpot,
  moderateZone,
  setZoneHidden,
  moderateRoute,
  setRouteHidden,
  backendLive,
} from "@/lib/api-client";
import type { SpotPhoto } from "@/lib/types";
import type { MapData } from "@/lib/api-client";

const CENTER: [number, number] = [55.6761, 12.5683];
const ZOOM = 12;

// Bounded clock for staleness math — captured once at module load so the
// component stays pure (see react-hooks/purity).
const STALE_NOW = Date.now();

import { userIcon } from "@/lib/leaflet-icons";
import {
  DEFAULT_MARKER,
  getMarkerColor,
  resolveMarker,
  makeMarkerDivIcon,
  markerSizePx,
  isMarkerShape,
  zoneLabelIcon,
  type MarkerShapeName,
} from "@/lib/markers";
import { SpotTooltip } from "./SpotTooltip";
import { compressImageFile } from "@/lib/images";
import { Button } from "@/components/ui/button";
import {
  IconCircle,
  IconLink,
  IconPlus,
  IconRuler,
  IconPolygon,
  IconPolyline,
  IconDirections,
  IconX,
} from "./icons";
import { SpotDetailPanel, type SpotDetailBundle } from "./map/SpotDetailPanel";
import { MapToolbar } from "./map/MapToolbar";
import { Legend } from "./map/Legend";
import { MeasureCard } from "./map/MeasureCard";
import { LayerPanel } from "./map/LayerPanel";
import { HeatOverlay } from "./map/HeatOverlay";
import { AddSpotForm } from "./map/AddSpotForm";
import { DrawForm, type DrawKind } from "./map/DrawForm";
import { ShapePanel } from "./map/ShapePanel";
import { DirectionsCard } from "./map/DirectionsCard";

// A rotated triangle at each route segment's midpoint, so the line shows which
// way it runs. Purely decorative: markers ignore clicks.
function arrowIcon(deg: number, color: string): L.DivIcon {
  return L.divIcon({
    className: "route-arrow-wrap",
    html: `<span class="route-arrow" style="transform: rotate(${deg}deg); border-bottom-color: ${color}"></span>`,
    iconSize: [12, 12],
    iconAnchor: [6, 6],
  });
}

function RouteArrows({
  id,
  points,
  color,
}: {
  id?: string;
  points: [number, number][];
  color: string;
}) {
  return (
    <>
      {points.slice(1).map((p, i) => {
        // At most ~24 arrows: a 2,000-point route must not add 2,000 markers.
        const step = Math.max(1, Math.ceil((points.length - 1) / 24));
        if (i % step !== 0) return null;
        const a = points[i];
        const mid: [number, number] = [
          (a[0] + p[0]) / 2,
          (a[1] + p[1]) / 2,
        ];
        return (
          <Marker
            key={`${id}-arrow-${i}`}
            position={mid}
            icon={arrowIcon(bearing(a, p), color)}
            interactive={false}
            keyboard={false}
          />
        );
      })}
    </>
  );
}

const markerIconCache = new Map<string, L.Icon | L.DivIcon>();
function spotIconFor(
  emoji: string,
  color: string,
  selected = false,
  size = 38,
  shape: MarkerShapeName = "circle",
  status?: "open" | "closed" | "unknown" | null
): L.Icon | L.DivIcon {
  // A selected pin, a pin size, a shape and a status ring each make their own
  // cached icon, so Leaflet swaps the element only when one of them changes
  // (and never on every render).
  const key = `${emoji}:${color}:${size}:${shape}:${selected ? "on" : "off"}:${status ?? ""}`;
  let icon = markerIconCache.get(key);
  if (!icon) {
    icon = makeMarkerDivIcon(emoji, color, size, selected, shape, status);
    markerIconCache.set(key, icon);
  }
  return icon;
}

// A zone's label point: a circle's centre, or the mean of a polygon's points.
function zoneLabelPoint(zone: Zone): [number, number] | null {
  if (zone.shape === "circle" && zone.center) return zone.center;
  return centroid(zone.points ?? []);
}

// A spot's tooltip: the rich card, or just its name when the map keeps
// labels beside the pins (a map-creator option, so a map reads without
// hovering; the full card still opens on click).
function SpotMarkerTooltip({
  spot,
  score,
  labels,
}: {
  spot: Spot;
  score: number | null;
  labels: boolean;
}) {
  if (labels) {
    return (
      <Tooltip permanent direction="top" offset={[0, -12]} className="pm-label-tip">
        <span className="pm-label">{spot.name}</span>
      </Tooltip>
    );
  }
  return (
    <Tooltip direction="top" offset={[0, -12]}>
      <SpotTooltip
        name={spot.name}
        street={spot.street}
        city={spot.city}
        status={spot.status}
        score={score}
        hint="Click to view details"
        priceLevel={spot.priceLevel}
        tags={spot.tags ?? undefined}
        tip={spot.tip}
      />
    </Tooltip>
  );
}

function FlyTo({ center }: { center: [number, number] | null }) {
  const map = useMap();
  useEffect(() => {
    if (center) map.flyTo(center, Math.max(map.getZoom(), 15));
  }, [center, map]);
  return null;
}

function ViewWatcher({
  onMove,
}: {
  onMove: (center: [number, number], zoom: number) => void;
}) {
  const map = useMap();
  useEffect(() => {
    const report = () => {
      const c = map.getCenter();
      onMove([c.lat, c.lng], map.getZoom());
    };
    map.on("zoomend", report);
    map.on("moveend", report);
    report();
    return () => {
      map.off("zoomend", report);
      map.off("moveend", report);
    };
  }, [map, onMove]);
  return null;
}

// Padding for a fit: the map's chrome (toolbar, filters, notes, detail panel,
// rail, legend, attribution) sits over the map itself, so the spots have to
// land in the clear area between it. Each inset is measured from the DOM and
// capped, so a phone's stacked cards cannot squeeze the fit away; the pins
// are anchored at their bottom, so their body and label sit above the point
// the fit places.
function fitOptions(map: L.Map, pinSize: number): L.FitBoundsOptions {
  const box = map.getContainer().getBoundingClientRect();
  const inset = (
    edge: "top" | "right" | "bottom",
    selectors: string[]
  ): number => {
    let value = 0;
    for (const selector of selectors) {
      for (const el of document.querySelectorAll(selector)) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (edge === "top") value = Math.max(value, r.bottom - box.top);
        if (edge === "right") value = Math.max(value, box.right - r.left);
        if (edge === "bottom") value = Math.max(value, box.bottom - r.top);
      }
    }
    return value;
  };
  const rooms = pinSize + 22; // the pin body and its label, above the anchor
  const top = Math.min(
    box.height * 0.6,
    Math.max(
      16,
      inset("top", [
        "#map-controls",
        ".map-filter-bar",
        "#map-note",
        "#map-spots-note",
      ]) +
        rooms
    )
  );
  const right = Math.min(
    box.width * 0.45,
    Math.max(16, inset("right", [".map-rail", "#details"]) + pinSize / 2 + 12)
  );
  const bottom = Math.min(
    box.height * 0.2,
    Math.max(
      16,
      inset("bottom", [
        ".choropleth-legend-wrap",
        ".leaflet-control-attribution",
      ]) + 12
    )
  );
  return {
    paddingTopLeft: [16 + pinSize / 2, top],
    paddingBottomRight: [right, bottom],
    maxZoom: 16,
  };
}

// Wheel zoom is a map setting: the container's prop only covers the first
// mount, so it is applied again whenever the setting (or the map) changes.
function ScrollZoom({ enabled }: { enabled: boolean }) {
  const map = useMap();
  useEffect(() => {
    if (enabled) map.scrollWheelZoom.enable();
    else map.scrollWheelZoom.disable();
  }, [map, enabled]);
  return null;
}

// "Show a scale bar": Leaflet's scale control in the map's units, in the
// bottom-right corner next to the zoom buttons.
function ScaleBar({ units }: { units: Units }) {
  const map = useMap();
  useEffect(() => {
    const control = L.control.scale({
      position: "bottomright",
      metric: units === "metric",
      imperial: units === "imperial",
      maxWidth: 120,
    });
    control.addTo(map);
    return () => {
      control.remove();
    };
  }, [map, units]);
  return null;
}

// "Show every spot": fit the map to those points, in the area the chrome
// leaves clear.
function FitBounds({
  points,
  pinSize,
}: {
  points: [number, number][] | null;
  pinSize: number;
}) {
  const map = useMap();
  useEffect(() => {
    if (!points || points.length === 0) return;
    map.fitBounds(points, fitOptions(map, pinSize));
    // The pin size is read at fit time: changing it should not re-fit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, map]);
  return null;
}

// A big map loads only the spots in view: every pan reports the new bounds so
// the map can fetch the spots that came into view (debounced, so a smooth pan
// asks once at its end).
function SpotsInView({
  truncated,
  onView,
}: {
  truncated: boolean;
  onView: (bbox: [number, number, number, number]) => void;
}) {
  const map = useMap();
  useEffect(() => {
    if (!truncated) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const report = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        const b = map.getBounds();
        onView([b.getSouth(), b.getWest(), b.getNorth(), b.getEast()]);
      }, 350);
    };
    map.on("moveend", report);
    report();
    return () => {
      map.off("moveend", report);
      if (timer) clearTimeout(timer);
    };
  }, [map, truncated, onView]);
  return null;
}

function FlyToView({
  target,
}: {
  target: { center: [number, number]; zoom: number } | null;
}) {
  const map = useMap();
  useEffect(() => {
    if (target) map.flyTo(target.center, target.zoom, { duration: 1.2 });
  }, [target, map]);
  return null;
}

export function MapsHomePage({
  initialCenter,
  initialZoom,
  initialAdd,
  initialSpotId,
}: {
  initialCenter?: [number, number];
  initialZoom?: number;
  initialAdd?: boolean;
  initialSpotId?: string | null;
}) {
  const { theme } = useTheme();
  const [mapStyle, setMapStyle] = useState<MapStyle>("osm");
  const tiles = tileLayer(theme, mapStyle);
  const { userId, user } = useAuth();
  const {
    maps,
    activeMap,
    selectMap,
    spots,
    spotsLoading,
    addSpot,
    mapData,
    loadSpotsInView,
    spotsView,
    patchMapData,
    zones,
    routes,
    addZone,
    addRoute,
    updateZone,
    deleteZone,
    updateRoute,
    deleteRoute,
  } = useMapData();
  const router = useRouter();
  const baseCenter = activeMap?.baseCenter;
  // "anyone" maps let anonymous visitors contribute; every other mode requires
  // a signed-in account. (Moderator/owner-only restrictions on "invitedOnly"
  // maps are enforced server-side.)
  const canContribute = !!(userId || activeMap?.collaborationMode === "anyone");
  const baseZoom = activeMap?.baseZoom;
  const [mapCenter, setMapCenter] = useState<[number, number]>(
    initialCenter ?? (baseCenter ? [baseCenter.lat, baseCenter.lng] : CENTER)
  );
  const [mapZoom, setMapZoom] = useState(initialZoom ?? (baseZoom ?? ZOOM));
  // "Show every spot": set to the spots' positions on each click, so the map
  // fits them (a new array every time, so a second click fits again).
  const [fitRequest, setFitRequest] = useState<[number, number][] | null>(null);
  const onMapMove = useCallback((c: [number, number], z: number) => {
    setMapCenter(c);
    setMapZoom(z);
  }, []);
  const [viewCopied, setViewCopied] = useState(false);
  const [mapLinkCopied, setMapLinkCopied] = useState(false);
  const [userLocation, setUserLocation] = useState<[number, number] | null>(
    null
  );
  const viewTargetRef = useRef<{ center: [number, number]; zoom: number } | null>(
    null
  );

  const [selected, setSelected] = useState<Spot | null>(null);
  const [bundle, setBundle] = useState<SpotDetailBundle | null>(null);
  const [status, setStatusState] = useState<SpotStatus>("unknown");
  const [reviewText, setReviewText] = useState("");
  const [reviewScore, setReviewScore] = useState(3);
  // Loaded photo bytes for a spot, keyed by spot id. Kept outside the bundle so
  // a lazy fetch doesn't clobber the reviews/comments already on screen.
  const [spotPhotos, setSpotPhotos] = useState<Record<string, SpotPhoto[]>>({});
  const [photosLoading, setPhotosLoading] = useState(false);
  // Reply drafts are keyed `${reviewId}:${parentCommentId}` ("root" = reply to
  // the review itself). replyTarget is the comment currently being replied to.
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [replyTarget, setReplyTarget] = useState<{
    reviewId: string;
    commentId: string | null;
  } | null>(null);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState<[number, number] | null>(null);
  const [newName, setNewName] = useState("");
  const [newStreet, setNewStreet] = useState("");
  const [newCity, setNewCity] = useState("");
  const [newMarker, setNewMarker] = useState<string | null>(null);
  const [newMarkerColor, setNewMarkerColor] = useState<string | null>(null);
  const [newPriceLevel, setNewPriceLevel] = useState<number | null>(null);
  const [newHoursNote, setNewHoursNote] = useState("");
  const [newTagsText, setNewTagsText] = useState("");
  const [newTip, setNewTip] = useState("");
  const [addError, setAddError] = useState("");
  const [submitMsg, setSubmitMsg] = useState<string | null>(null);
  // Zone/route drawing state.
  const [drawMode, setDrawMode] = useState<DrawKind | null>(null);
  const [drawPoints, setDrawPoints] = useState<[number, number][]>([]);
  // Circle zones: centre + radius (metres, as typed text so the field can be
  // edited freely before it parses).
  const [drawCenter, setDrawCenter] = useState<[number, number] | null>(null);
  const [drawRadius, setDrawRadius] = useState("");
  // Set while an existing shape is being redrawn (its geometry is replaced).
  const [drawEditing, setDrawEditing] = useState<{ kind: DrawKind; id: string } | null>(null);
  // Details panel for a zone/route picked on the map.
  const [shapeSelected, setShapeSelected] = useState<{
    kind: "zone" | "route";
    doc: Zone | Route;
  } | null>(null);
  const [shapeDraft, setShapeDraft] = useState<Zone | Route | null>(null);
  const [shapeError, setShapeError] = useState("");
  const [shapeBusy, setShapeBusy] = useState(false);
  const [shapeConfirmDelete, setShapeConfirmDelete] = useState(false);
  const [drawUndo, setDrawUndo] = useState<[number, number][][]>([]);
  const [drawRedo, setDrawRedo] = useState<[number, number][][]>([]);
  const [drawName, setDrawName] = useState("");
  const [drawDesc, setDrawDesc] = useState("");
  const [drawColor, setDrawColor] = useState<string>(DEFAULT_MARKER.color);
  const [drawValue, setDrawValue] = useState("");
  const [drawCount, setDrawCount] = useState("");
  const [drawError, setDrawError] = useState("");
  // Map search & layer filters.
  const [searchQuery, setSearchQuery] = useState("");
  const [showSpots, setShowSpots] = useState(true);
  const [showZones, setShowZones] = useState(true);
  const [showRoutes, setShowRoutes] = useState(true);
  // Choropleth: when on, zones with a numeric `value` are filled by value
  // color instead of their own `color`, and a legend is shown.
  const [choropleth, setChoropleth] = useState(true);
  // Layer panel + heatmap overlay.
  const [layersOpen, setLayersOpen] = useState(false);
  const [heatmap, setHeatmap] = useState(false);
  // Measurement mode: click points on the map to read distance (2+ points) or
  // area (3+ points). Transient — nothing is persisted.
  const [measureMode, setMeasureMode] = useState<"distance" | "area" | null>(null);
  const [measurePoints, setMeasurePoints] = useState<[number, number][]>([]);
  const [measureUndo, setMeasureUndo] = useState<[number, number][][]>([]);
  const [measureRedo, setMeasureRedo] = useState<[number, number][][]>([]);
  const [measureUnits, setMeasureUnits] = useState<"metric" | "imperial">("metric");
  // Directions: an automatic road route between two points (or two spots).
  const [dir, setDir] = useState<{
    mode: boolean;
    from: [number, number] | null;
    to: [number, number] | null;
    fromLabel: string | null;
    toLabel: string | null;
    profile: RouteProfileName;
  }>({
    mode: false,
    from: null,
    to: null,
    fromLabel: null,
    toLabel: null,
    profile: "driving",
  });
  const [dirRoute, setDirRoute] = useState<RoadRoute | null>(null);
  const [dirLoading, setDirLoading] = useState(false);
  const [dirError, setDirError] = useState("");
  const [measureHover, setMeasureHover] = useState<[number, number] | null>(null);
  // Tag & rating filters (public map). Tag filter selects spots carrying a tag;
  // rating filter shows only spots meeting a minimum average review score.
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  const [minRating, setMinRating] = useState(0);
  // Search jump: when a query has matches, fly to the first/last-selected result.
  const [searchFlyId, setSearchFlyId] = useState<string | null>(null);
  const flyTargetRef = useRef<[number, number] | null>(null);

  // Reset drawing whenever the active map changes.
  useEffect(() => {
    setDrawMode(null);
    setDrawPoints([]);
    setDrawUndo([]);
    setDrawRedo([]);
    setDrawName("");
    setDrawDesc("");
    setDrawError("");
    setMeasureMode(null);
    setMeasurePoints([]);
    setMeasureUndo([]);
    setMeasureRedo([]);
    setAdding(false);
    setDraft(null);
    // Apply the map's default experience (basemap, initial layers, sort).
    setMapStyle(activeMap?.tiles ?? "osm");
    setShowSpots(activeMap?.defaultLayerSpots ?? true);
    setShowZones(activeMap?.defaultLayerZones ?? true);
    setShowRoutes(activeMap?.defaultLayerRoutes ?? true);
    setChoropleth(activeMap?.defaultLayerChoropleth ?? true);
    setHeatmap(activeMap?.defaultLayerHeat ?? false);
    setSelected(null);
    setShapeSelected(null);
    setShapeDraft(null);
    setShapeConfirmDelete(false);
    setDrawCenter(null);
    setDrawRadius("");
    setDrawEditing(null);
    // Fly to the map's configured base center/zoom when switching maps,
    // unless it opens framed on its spots instead (the fit below wins).
    if (baseCenter && !activeMap?.openFitsSpots) {
      viewTargetRef.current = {
        center: [baseCenter.lat, baseCenter.lng],
        zoom: baseZoom ?? ZOOM,
      };
    }
  }, [activeMap?._id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Opening the page via ?add=1 (the nav "+ Add spot" CTA) pre-opens the
  // add-spot flow. Requires a signed-in user (or an "anyone" map).
  useEffect(() => {
    if (!initialAdd) return;
    setDrawMode(null);
    setDrawPoints([]);
    setAddError("");
    if (!canContribute) {
      setAddError("You must be signed in to add a spot.");
      return;
    }
    setAdding(true);
    // One-shot deep link: drop `add=1` from the address so the nav's
    // "Add spot" link opens the form again after it has been closed.
    const url = new URL(window.location.href);
    if (url.searchParams.has("add")) {
      url.searchParams.delete("add");
      router.replace(url.pathname + url.search, { scroll: false });
    }
  }, [initialAdd, canContribute, router]);

  // Map-level "freeze submissions" lock: the owner may still contribute, and
  // drawing is additionally governed by the map's `collaborationDraw` (falling
  // back to the older `collaborationMode`, so maps that only set that still
  // let people draw).
  const isMapOwner = !!(userId && userId === activeMap?.ownerId);
  const mapFrozen = !!activeMap?.freezeSubmissions && !isMapOwner;
  const collaborationDraw =
    activeMap?.collaborationDraw ?? activeMap?.collaborationMode ?? "loggedIn";
  const canStartDraw =
    !!activeMap?._id &&
    !mapFrozen &&
    (collaborationDraw === "anyone" ||
      (!!userId &&
        (collaborationDraw === "loggedIn" ||
          (collaborationDraw === "invitedOnly" && isMapOwner))));

  // "Zoom to visitor's location on open" map setting.
  useEffect(() => {
    if (!activeMap?._id || activeMap.zoomToUser !== true) return;
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLocation([pos.coords.latitude, pos.coords.longitude]);
        viewTargetRef.current = {
          center: [pos.coords.latitude, pos.coords.longitude],
          zoom: 15,
        };
      },
      () => {}
    );
  }, [activeMap?._id, activeMap?.zoomToUser]);

  const pickMarkerEmoji =
    newMarker ?? activeMap?.defaultMarker ?? DEFAULT_MARKER.emoji;
  const pickMarkerColor =
    newMarkerColor ??
    resolveMarker(activeMap?.defaultMarker).color ??
    activeMap?.defaultMarkerColor ??
    DEFAULT_MARKER.color;

  // Average rating per spot, so map tooltips and the rating filter can use the
  // community score without an extra fetch per marker.
  const avgBySpot = useMemo(() => {
    const sums = new Map<string, { total: number; count: number }>();
    for (const r of mapData.reviews) {
      if (!Number.isFinite(r.score)) continue;
      const cur = sums.get(r.spotId) ?? { total: 0, count: 0 };
      cur.total += r.score;
      cur.count += 1;
      sums.set(r.spotId, cur);
    }
    const out = new Map<string, number>();
    for (const [spotId, v] of sums) {
      if (v.count > 0) out.set(spotId, v.total / v.count);
    }
    return out;
  }, [mapData.reviews]);

  // Freshness: a spot needing verification is one that hasn't been confirmed
  // (created/edited/verified) within the map's `staleAfterDays` window.
  const staleDays = activeMap?.staleAfterDays ?? 0;
  const staleThreshold = staleDays > 0 ? STALE_NOW - staleDays * 86400000 : null;
  const isSpotStale = useCallback(
    (s: Spot): boolean => {
      if (!staleThreshold) return false;
      const ref = s.lastVerifiedAt ?? s.updatedAt ?? s.createdAt;
      if (!ref) return false;
      const t = Date.parse(ref);
      return Number.isFinite(t) && t < staleThreshold;
    },
    [staleThreshold]
  );

  // Duplicate guard: when the map disallows duplicates, warn as soon as the
  // typed name matches an existing spot on the map.
  const duplicateWarning = useMemo(() => {
    if (activeMap?.allowDuplicateSpots !== false || !newName.trim()) return null;
    const match = spots.find(
      (s) => s.name.trim().toLowerCase() === newName.trim().toLowerCase()
    );
    return match
      ? `A spot named “${match.name}” already exists on this map.`
      : null;
  }, [activeMap?.allowDuplicateSpots, newName, spots]);

  // Search/filter derived views. A spot matches when the query is a
  // case-insensitive substring of its name, city, street or tags.
  const q = searchQuery.trim().toLowerCase();
  const searchableSpots = q
    ? spots.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.city?.toLowerCase().includes(q) ||
          s.street?.toLowerCase().includes(q) ||
          (s.tags ?? []).some((t) => t.toLowerCase().includes(q))
      )
    : spots;

  // Tag & rating filters apply on top of the search. A spot must carry the
  // selected tag (if any) and, when a minimum rating is set, have reviews
  // averaging at least that score and at least one score.
  const tagFiltered = tagFilter
    ? searchableSpots.filter((s) => (s.tags ?? []).includes(tagFilter))
    : searchableSpots;
  const ratingFiltered =
    minRating > 0
      ? tagFiltered.filter((s) => {
          const avg = avgBySpot.get(s._id ?? "");
          return avg !== undefined && avg >= minRating;
        })
      : tagFiltered;
  const visibleSpots = useMemo(() => {
    if (!showSpots) return [];
    const sortMode = activeMap?.defaultSpotSort ?? "newest";
    const list = [...ratingFiltered];
    if (sortMode === "rating") {
      list.sort(
        (a, b) =>
          (avgBySpot.get(b._id ?? "") ?? -1) - (avgBySpot.get(a._id ?? "") ?? -1) ||
          (b.createdAt ?? "").localeCompare(a.createdAt ?? "")
      );
    } else if (sortMode === "name") {
      list.sort((a, b) => a.name.localeCompare(b.name));
    } else {
      list.sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
    }
    return list;
  }, [showSpots, ratingFiltered, avgBySpot, activeMap?.defaultSpotSort]);
  const visibleZones = showZones ? zones : [];
  const visibleRoutes = showRoutes ? routes : [];

  // Map-creator choices for the pins: their size and shape, names beside
  // them, a ring by status; plus zone names, route arrows and the legend.
  const pinSize = markerSizePx(activeMap?.markerSize);
  const labelsOn = activeMap?.markerLabels === true;
  const pinShape: MarkerShapeName = isMarkerShape(activeMap?.markerShape)
    ? activeMap.markerShape
    : "circle";
  const statusRings = activeMap?.statusRing === true;
  const zoneLabels = activeMap?.zoneLabels === true;
  const routeArrows = activeMap?.routeArrows !== false;
  const showLegend = activeMap?.showLegend !== false;

  // Visitor-facing chrome and units, also from the map's settings: the filter
  // card, the action rail, the zoom buttons, wheel zoom and a scale bar, and
  // the units every measurement readout uses.
  const mapUnits: Units = activeMap?.units === "imperial" ? "imperial" : "metric";
  const showFilters = activeMap?.showFilters !== false;
  const showRail = activeMap?.showRail !== false;
  const scrollZoom = activeMap?.scrollZoom !== false;
  const showZoomControl = activeMap?.showZoomControl !== false;

  // The measure card starts in the map's units; a visitor can still switch
  // it for the session, and a new map (or a new setting) resets it.
  useEffect(() => {
    setMeasureUnits(activeMap?.units === "imperial" ? "imperial" : "metric");
  }, [activeMap?._id, activeMap?.units]);

  // Choropleth overlay: zones are filled by a numeric `value` mapped onto a
  // color ramp. Values can be set manually (`zone.value`) or auto-derived from
  // the spots inside each zone (`aggregateZoneValues`), controlled by the map's
  // `choroplethMetric`. The ramp can be switched live (per-map default or a
  // local override via the layer panel).
  const CHOROPLETH_METRIC: "priceLevel" | "rating" =
    activeMap?.choroplethMetric === "rating" ? "rating" : "priceLevel";
  const [choroplethRampName, setChoroplethRampName] = useState<ChoroplethRampName>(
    activeMap?.choroplethRamp === "diverging" ? "diverging" : "sequential"
  );
  // Synchronize the ramp selector when switching maps (Sanity settings are the
  // source of truth until the user overrides them).
  useEffect(() => {
    setChoroplethRampName(activeMap?.choroplethRamp === "diverging" ? "diverging" : "sequential");
  }, [activeMap?._id, activeMap?.choroplethRamp]);
  const choroplethRamp = RAMP_BY_NAME[choroplethRampName];

  // Augment zones with auto-computed values so the overlay stays meaningful
  // even before anyone hand-enters numbers. Explicit `value` always wins.
  const zoneStats = useMemo(
    () => aggregateZoneValues(zones, spots, avgBySpot, CHOROPLETH_METRIC),
    [zones, spots, avgBySpot, CHOROPLETH_METRIC]
  );
  const valuedZones = useMemo(() => {
    const explicit = new Set(zones.filter((z) => Number.isFinite(z.value)));
    return zones.map((z) => {
      if (explicit.has(z)) return z;
      const stats = zoneStats.get(z._id ?? "");
      if (!stats) return z;
      return { ...z, value: stats.value, valueCount: stats.count };
    });
  }, [zones, zoneStats]);
  const hasChoroplethData = valuedZones.some((z) => Number.isFinite(z.value));
  // Heatmap is usable once any visible spot carries a price level or rating.
  const heatmapReady = showSpots && spots.some((s) => {
    const pl = s.priceLevel ?? 0;
    return pl >= 1 || (avgBySpot.get(s._id ?? "") ?? 0) > 0;
  });
  // Intensity points for the heat layer — same metric as the choropleth.
  const heatPoints = useMemo(() => {
    if (!heatmapReady) return [];
    const denom = CHOROPLETH_METRIC === "rating" ? 5 : 4;
    return visibleSpots
      .map((s) => {
        const raw =
          CHOROPLETH_METRIC === "rating"
            ? (avgBySpot.get(s._id ?? "") ?? 0)
            : (s.priceLevel ?? 0);
        return { pos: [s.lat, s.lng] as [number, number], v: Math.max(0, Math.min(1, raw / denom)) };
      })
      .filter((d) => d.v > 0);
  }, [heatmapReady, visibleSpots, avgBySpot, CHOROPLETH_METRIC]);
  const chloroplethValued = useMemo(
    () => valuedZones.filter((z) => Number.isFinite(z.value)),
    [valuedZones]
  );
  const choroplethRange = useMemo(() => {
    let lo = Infinity;
    let hi = -Infinity;
    for (const z of valuedZones) {
      if (!Number.isFinite(z.value)) continue;
      if ((z.value ?? NaN) < lo) lo = z.value!;
      if ((z.value ?? NaN) > hi) hi = z.value!;
    }
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) return null;
    return lo === hi ? { min: lo - 0.5, max: hi + 0.5 } : { min: lo, max: hi };
  }, [valuedZones]);
  // Auto-value for a freshly drawn / measured zone. When nobody types a number,
  // average the map's choropleth metric across the spots inside the new shape
  // and store it, so the saved document matches what the overlay already shows
  // instead of staying valueless until someone edits it by hand.
  const autoZoneValue = useCallback(
    (points: [number, number][]): { value: number; count: number } | null =>
      aggregateZoneValues(
        [{ _id: "draft", points }],
        spots,
        avgBySpot,
        CHOROPLETH_METRIC
      ).get("draft") ?? null,
    [spots, avgBySpot, CHOROPLETH_METRIC]
  );
  const zoneFillColor = useCallback(
    (z: Zone): string => {
      if (choropleth && choroplethRange && Number.isFinite(z.value)) {
        return valueToColor(z.value!, choroplethRange.min, choroplethRange.max, choroplethRamp);
      }
      return z.color || activeMap?.accentColor || DEFAULT_MARKER.color;
    },
    [choropleth, choroplethRange, choroplethRamp, activeMap?.accentColor]
  );

  // The most common tags on this map, capped so the chip row stays compact.
  const topTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of spots) {
      for (const t of s.tags ?? []) {
        const key = t.trim().toLowerCase();
        if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 12)
      .map(([tag]) => tag);
  }, [spots]);

  // When the user types a search, fly to the best match and remember its id so
  // When the user types a search, fly to the best match and remember its id so
  // a repeated/edited query re-centers without double-flying on every render.
  const searchBest = q && searchableSpots.length > 0 ? searchableSpots[0] : null;
  const searchBestId = searchBest?._id ?? null;
  const searchBestPos: [number, number] | null = searchBest
    ? [searchBest.lat, searchBest.lng]
    : null;
  useEffect(() => {
    if (!searchBestId || searchBestId === searchFlyId) return;
    setSearchFlyId(searchBestId);
    if (searchBestPos) flyTargetRef.current = searchBestPos;
    setSelected(searchBest!);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchBestId, searchBestPos, searchFlyId]);

  const loadBundle = (spot: Spot, data: MapData): SpotDetailBundle => {
    const reviews = data.reviews
      .filter((r) => r.spotId === spot._id)
      .map((r) => ({
        ...r,
        author: r.user_fk ? `User ${r.user_fk.slice(0, 6)}` : "Anonymous",
        comments: data.comments
          .filter((c) => c.reviewId === r._id)
          .map((c) => ({
            ...c,
            author:
              c.authorName ||
              (c.user_fk ? `User ${c.user_fk.slice(0, 6)}` : "Anonymous"),
          })),
      }));
    const scores = reviews.map((r) => r.score).filter((n) => Number.isFinite(n));
    const avgScore = scores.length
      ? scores.reduce((a, b) => a + b, 0) / scores.length
      : null;
    return {
      reviews,
      photos: data.photos.filter((p) => p.spotId === spot._id),
      avgScore,
    };
  };

  useEffect(() => {
    const current = selected
      ? mapData.spots.find((s) => s._id === selected._id) ?? selected
      : null;
    setBundle(current ? loadBundle(current, mapData) : null);
    setStatusState(current?.status ?? "unknown");
  }, [selected, mapData]);

  // Photo bytes are NOT in mapData (metadata only). Fetch them per spot the
  // first time its details open, then reuse the cache. Demo mode already has
  // the bytes, so only the live backend fetches on demand.
  useEffect(() => {
    if (!backendLive || !selected?._id) return;
    if (spotPhotos[selected._id]) return;
    const spotId = selected._id;
    let cancelled = false;
    setPhotosLoading(true);
    fetchPhotos(spotId)
      .then((arr) => {
        if (cancelled) return;
        setSpotPhotos((prev) => ({ ...prev, [spotId]: arr }));
      })
      .catch(() => {
        // ignore — the spot just shows no photos
      })
      .finally(() => {
        if (!cancelled) setPhotosLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selected, spotPhotos]);

  const openSpot = useCallback((spot: Spot) => {
    // One panel at a time: a spot's details replace a shape's details.
    setShapeSelected(null);
    setShapeDraft(null);
    setSelected(spot);
    flyTargetRef.current = [spot.lat, spot.lng];
  }, []);

  // Clicking a Leaflet marker doesn't focus its icon, which would leave the
  // spot panel nothing to hand focus back to when it closes: focus the marker
  // first, then open the panel.
  // Directions: pick A, then B (a point on the map or a spot). A third pick
  // starts a new pair from A, and the road route follows automatically.
  const pointLabel = (p: [number, number]) =>
    `${p[0].toFixed(4)}, ${p[1].toFixed(4)}`;

  const setDirEndpoint = useCallback(
    (point: [number, number], label: string) => {
      setDirError("");
      setDirRoute(null);
      setDir((d) => {
        if (!d.from || d.to) {
          return { ...d, from: point, fromLabel: label, to: null, toLabel: null };
        }
        return { ...d, to: point, toLabel: label };
      });
    },
    []
  );

  const openSpotFromMarker = useCallback(
    (spot: Spot, e: L.LeafletMouseEvent) => {
      const el = e.target.getElement?.() as HTMLElement | undefined;
      el?.focus?.();
      if (dir.mode) {
        // Directions: a spot is an endpoint, not a panel to open.
        setDirEndpoint([spot.lat, spot.lng], spot.name);
        return;
      }
      openSpot(spot);
    },
    [openSpot, dir.mode, setDirEndpoint]
  );

  const startDirections = () => {
    // One mode at a time: directions replace adding, drawing and measuring.
    cancelDraw();
    cancelMeasure();
    setAdding(false);
    setDraft(null);
    setSelected(null);
    setShapeSelected(null);
    setShapeDraft(null);
    setDirError("");
    setDirRoute(null);
    setDir((d) => ({
      ...d,
      mode: !d.mode,
      from: null,
      to: null,
      fromLabel: null,
      toLabel: null,
    }));
  };

  const handleDirectionPlace = (p: [number, number]) => {
    setDirEndpoint(p, pointLabel(p));
  };

  const saveDirections = async () => {
    if (!activeMap || !dirRoute || !dir.from || !dir.to) return;
    if (!canContribute) {
      setDirError("You must be signed in to save a route.");
      return;
    }
    const points = simplifyPath(dedupePoints(dirRoute.points), 1.5);
    if (points.length < 2) {
      setDirError("There is no road route between those points.");
      return;
    }
    const name = (
      [dir.fromLabel, dir.toLabel].filter(Boolean).join(" → ") || "Directions"
    ).slice(0, 100);
    try {
      const res = await addRoute({
        mapId: activeMap._id,
        name,
        points,
        color: activeMap.accentColor ?? DEFAULT_MARKER.color,
        description: `${formatDistance(dirRoute.distance, mapUnits)} · ${formatDuration(dirRoute.duration)} — by ${routeProfileLabel(dir.profile)}.`,
        createdBy: userId ?? null,
      });
      setDir((d) => ({
        ...d,
        mode: false,
        from: null,
        to: null,
        fromLabel: null,
        toLabel: null,
      }));
      setDirRoute(null);
      if (res?.route) openShape("route", res.route);
    } catch (err) {
      setDirError(err instanceof Error ? err.message : "Could not save the route.");
    }
  };

  // A new map (or a new default) sets the directions profile.
  useEffect(() => {
    setDir((d) => ({
      ...d,
      profile:
        activeMap?.routeProfile === "walking" ||
        activeMap?.routeProfile === "cycling"
          ? activeMap.routeProfile
          : "driving",
    }));
  }, [activeMap?._id, activeMap?.routeProfile]);

  // Both endpoints set: ask the public OSRM server for the road route.
  useEffect(() => {
    if (!dir.mode || !dir.from || !dir.to) {
      setDirRoute(null);
      if (!dir.from || !dir.to) setDirError("");
      return;
    }
    const controller = new AbortController();
    setDirLoading(true);
    setDirError("");
    fetchRoadRoute(dir.from, dir.to, dir.profile, controller.signal)
      .then((route) => {
        if (!controller.signal.aborted) setDirRoute(route);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setDirRoute(null);
        setDirError(
          err instanceof Error
            ? err.message
            : "There is no road route between those points."
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setDirLoading(false);
      });
    return () => controller.abort();
  }, [dir.mode, dir.from, dir.to, dir.profile]);

  // A map can open framed on its spots instead of at the base center + zoom.
  // Once per map: panning afterwards must not snap back to the frame.
  const openedFitFor = useRef<string | null>(null);
  useEffect(() => {
    if (!activeMap?.openFitsSpots) return;
    if (!activeMap._id || spots.length === 0) return;
    if (openedFitFor.current === activeMap._id) return;
    openedFitFor.current = activeMap._id;
    setFitRequest(spots.map((s) => [s.lat, s.lng] as [number, number]));
  }, [activeMap?.openFitsSpots, activeMap?._id, spots]);

  // A spot the search or the filters hide takes its panel with it: leaving
  // the panel open would describe a marker that is no longer on the map.
  useEffect(() => {
    if (!selected?._id) return;
    if (visibleSpots.some((s) => s._id === selected._id)) return;
    setSelected(null);
  }, [selected, visibleSpots]);

  // The search field's Enter key: open the first spot the search matches.
  const openFirstMatch = useCallback(() => {
    const first = visibleSpots[0];
    if (first) openSpot(first);
  }, [visibleSpots, openSpot]);

  // "Show every spot": frame the spots the search and filters leave on the
  // map, so a filtered list or a far-away spot is one click away.
  const fitAllSpots = useCallback(() => {
    setFitRequest(visibleSpots.map((s) => [s.lat, s.lng] as [number, number]));
  }, [visibleSpots]);

  // Deep-link: `?spot=<id>` opens + flies to that spot once its data loads.
  // (Spots arrive asynchronously, so wait until the target exists in the list.)
  const initialSpotHandled = useRef(false);
  useEffect(() => {
    if (!initialSpotId || initialSpotHandled.current) return;
    const target = spots.find((s) => s._id === initialSpotId);
    if (!target) return;
    // Deferred by a tick: the spots can arrive during React's StrictMode
    // remount in development, and a state update from that first mount would be
    // dropped with it (the deep link then silently did nothing).
    const timer = setTimeout(() => {
      initialSpotHandled.current = true;
      openSpot(target);
    }, 0);
    return () => clearTimeout(timer);
  }, [initialSpotId, spots, openSpot]);

  const handleSaveReview = async () => {
    if (!selected || !selected._id) return;
    const created = await addReview(selected._id, reviewScore, reviewText, userId);
    if (created) patchMapData((d) => ({ ...d, reviews: [created, ...d.reviews] }));
    setReviewText("");
    setReviewScore(3);
  };

  const handleStatus = async (s: SpotStatus) => {
    if (!selected?._id) return;
    await setStatus(selected._id, s);
    patchMapData((d) => ({
      ...d,
      spots: d.spots.map((sp) => (sp._id === selected._id ? { ...sp, status: s } : sp)),
    }));
  };

  const handleVerify = async () => {
    if (!selected?._id) return;
    await verifySpot(selected._id);
    const now = new Date().toISOString();
    patchMapData((d) => ({
      ...d,
      spots: d.spots.map((sp) =>
        sp._id === selected._id
          ? { ...sp, lastVerifiedAt: now, updatedAt: now }
          : sp
      ),
    }));
  };

  const handleVote = async (reviewId: string) => {
    const res = await toggleHelpfulReview(reviewId, userId);
    if (res) {
      patchMapData((d) => ({
        ...d,
        reviews: d.reviews.map((r) =>
          r._id === reviewId
            ? { ...r, helpfulCount: res.count, voted: res.voted }
            : r
        ),
      }));
    }
  };

  const handleEditReview = async (reviewId: string, review: string, score: number) => {
    await updateReview(reviewId, review, score);
    patchMapData((d) => ({
      ...d,
      reviews: d.reviews.map((r) => (r._id === reviewId ? { ...r, review, score } : r)),
    }));
    setEditing(null);
  };

  const [editing, setEditing] = useState<{ id: string; review: string; score: number } | null>(null);

  // Author edit of their own spot (name/address/marker/color).
  const [editingSpot, setEditingSpot] = useState(false);
  const [editName, setEditName] = useState("");
  const [editStreet, setEditStreet] = useState("");
  const [editCity, setEditCity] = useState("");
  const [editZip, setEditZip] = useState(0);
  const [editMarker, setEditMarker] = useState<string | null>(null);
  const [editMarkerColor, setEditMarkerColor] = useState<string | null>(null);
  const [editPriceLevel, setEditPriceLevel] = useState<number | null>(null);
  const [editHoursNote, setEditHoursNote] = useState("");
  const [editTagsText, setEditTagsText] = useState("");
  const [editTip, setEditTip] = useState("");
  const [editSpotError, setEditSpotError] = useState("");

  // Report a spot for moderator review.
  const [reporting, setReporting] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [reportDone, setReportDone] = useState(false);

  const handleDeleteReview = async (reviewId: string) => {
    await deleteReview(reviewId);
    patchMapData((d) => ({
      ...d,
      reviews: d.reviews.filter((r) => r._id !== reviewId),
      comments: d.comments.filter((c) => c.reviewId !== reviewId),
    }));
  };

  const startEditSpot = (spot: Spot) => {
    setEditName(spot.name);
    setEditStreet(spot.street ?? "");
    setEditCity(spot.city ?? "");
    setEditZip(spot.zip ? Number(spot.zip) : 0);
    setEditMarker(spot.marker ?? null);
    setEditMarkerColor(spot.markerColor ?? null);
    setEditPriceLevel(spot.priceLevel ?? null);
    setEditHoursNote(spot.hoursNote ?? "");
    setEditTagsText((spot.tags ?? []).join(", "));
    setEditTip(spot.tip ?? "");
    setEditSpotError("");
    setEditingSpot(true);
  };

  const handleSaveOwnSpot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected?._id) return;
    setEditSpotError("");
    const updated = await updateOwnSpot(selected._id, {
      name: editName.trim(),
      street: editStreet.trim(),
      city: editCity.trim(),
      zip: editZip,
      marker: editMarker,
      markerColor: editMarkerColor,
      priceLevel: editPriceLevel,
      hoursNote: editHoursNote.trim(),
      tags: editTagsText.split(",").map((t) => t.trim()).filter(Boolean).slice(0, 8),
      tip: editTip.trim(),
    });
    if (!updated) {
      setEditSpotError("Could not save your changes.");
      return;
    }
    patchMapData((d) => ({
      ...d,
      spots: d.spots.map((s) => (s._id === selected._id ? updated : s)),
    }));
    setSelected(updated);
    setEditingSpot(false);
  };

  const handleComment = async (reviewId: string, parentId: string | null) => {
    const key = `${reviewId}:${parentId ?? "root"}`;
    const text = commentDrafts[key]?.trim();
    if (!text) return;
    const authorName =
      user?.firstName && user?.lastName
        ? `${user.firstName} ${user.lastName}`.trim()
        : user?.firstName || user?.email || undefined;
    const created = await addComment(reviewId, text, {
      userId,
      parentId,
      authorName,
    });
    if (created) patchMapData((d) => ({ ...d, comments: [...d.comments, created] }));
    setCommentDrafts((d) => ({ ...d, [key]: "" }));
    setReplyTarget(null);
  };

  const handleDeleteComment = async (commentId: string) => {
    await deleteComment(commentId);
    patchMapData((d) => {
      const ids = new Set<string>([commentId]);
      // Expand the set to include every reply beneath the deleted comment.
      let changed = true;
      while (changed) {
        changed = false;
        d.comments.forEach((c) => {
          if (c.parentId && ids.has(c.parentId) && c._id && !ids.has(c._id)) {
            ids.add(c._id);
            changed = true;
          }
        });
      }
      return { ...d, comments: d.comments.filter((c) => !(c._id && ids.has(c._id))) };
    });
    if (replyTarget?.commentId === commentId) setReplyTarget(null);
  };

  const handlePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selected?._id) return;
    const spotId = selected._id;
    try {
      // Downscale before storing: a phone photo is 4-8 MB as a data URL, but
      // ~150 KB after resizing to 1280 px.
      const dataUrl = await compressImageFile(file);
      const created = await addSpotPhoto(spotId, dataUrl, userId);
      if (created) {
        setSpotPhotos((prev) => ({
          ...prev,
          [spotId]: [created, ...(prev[spotId] ?? [])],
        }));
        patchMapData((d) => ({
          ...d,
          photos: [created, ...d.photos],
        }));
      }
    } catch (err) {
      setEditSpotError((err as Error).message || "Could not add that photo.");
    } finally {
      e.target.value = "";
    }
  };

  const handleDeleteSpot = async () => {
    if (!selected?._id) return;
    if (!confirm("Delete this spot permanently?")) return;
    await deleteSpot(selected._id);
    patchMapData((d) => ({
      ...d,
      spots: d.spots.filter((s) => s._id !== selected._id),
      reviews: d.reviews.filter((r) => r.spotId !== selected._id),
      comments: d.comments.filter((c) =>
        !d.reviews.some((r) => r._id === c.reviewId && r.spotId === selected._id)
      ),
    }));
    setSelected(null);
  };

  const closeShape = useCallback(() => {
    setShapeSelected(null);
    setShapeDraft(null);
    setShapeError("");
    setShapeConfirmDelete(false);
  }, []);

  // Start drawing a zone (polygon), a route, or a circle (centre + radius).
  // `editing` redraws an existing shape: its geometry is replaced on save.
  const startDraw = (mode: DrawKind, editing?: { id: string }) => {
    setDir((d) => (d.mode ? { ...d, mode: false } : d));
    // Gate by the map's drawing permission + freeze state.
    if (!canStartDraw) {
      setAddError(
        mapFrozen
          ? "Submissions are frozen for this map."
          : "You must be signed in to draw on this map."
      );
      return;
    }
    // Drawing and spot-adding are mutually exclusive.
    setAdding(false);
    setDraft(null);
    setAddError("");
    setDrawError("");
    setDrawPoints([]);
    setDrawUndo([]);
    setDrawRedo([]);
    setDrawCenter(null);
    setDrawRadius("");
    setDrawValue("");
    setDrawCount("");
    // New shapes share the map's accent colour (like measured zones do).
    setDrawColor(activeMap?.accentColor ?? DEFAULT_MARKER.color);
    setDrawName("");
    setDrawDesc("");
    setDrawEditing(editing ? { kind: mode, id: editing.id } : null);
    if (editing) {
      const doc =
        mode === "route"
          ? routes.find((r) => r._id === editing.id)
          : zones.find((z) => z._id === editing.id);
      if (doc) {
        setDrawName(doc.name);
        setDrawDesc(doc.description ?? "");
        setDrawColor(
          doc.color || activeMap?.accentColor || DEFAULT_MARKER.color
        );
        if ("value" in doc) {
          setDrawValue(Number.isFinite(doc.value) ? String(doc.value) : "");
          setDrawCount(
            Number.isFinite(doc.valueCount) ? String(doc.valueCount) : ""
          );
        }
      }
    }
    // Measuring is excluded while drawing.
    setMeasureMode(null);
    setMeasurePoints([]);
    setMeasureUndo([]);
    setMeasureRedo([]);
    closeShape();
    setDrawMode(mode);
  };

  const cancelDraw = () => {
    setDrawMode(null);
    setDrawPoints([]);
    setDrawUndo([]);
    setDrawRedo([]);
    setDrawCenter(null);
    setDrawRadius("");
    setDrawEditing(null);
    setDrawName("");
    setDrawDesc("");
    setDrawValue("");
    setDrawCount("");
    setDrawError("");
  };

  // Snap a click onto a nearby spot or shape corner (within ~10 screen pixels),
  // so a shape drawn next to existing content lines up instead of drifting.
  const snapPoint = (p: [number, number]): [number, number] => {
    const candidates: [number, number][] = [];
    for (const spot of spots) candidates.push([spot.lat, spot.lng]);
    for (const zone of zones) {
      if (zone.points) candidates.push(...zone.points);
      if (zone.center) candidates.push(zone.center);
    }
    for (const route of routes) if (route.points) candidates.push(...route.points);
    const maxMeters = metersPerPixel(p[0], mapZoom) * 10;
    return snapTo(p, candidates, maxMeters) ?? p;
  };

  const handleDrawPlace = (p: [number, number]) => {
    const snapped = snapPoint(p);
    if (drawMode === "circle") {
      if (!drawCenter) {
        setDrawCenter(snapped);
        return;
      }
      const meters = haversineDistance(drawCenter, snapped);
      setDrawRadius(String(Math.max(10, Math.round(meters))));
      return;
    }
    // Clicking the first corner again closes the outline instead of doubling it.
    if (
      drawMode === "zone" &&
      drawPoints.length >= 3 &&
      haversineDistance(snapped, drawPoints[0]) <=
        metersPerPixel(snapped[0], mapZoom) * 10
    ) {
      return;
    }
    setDrawPoints((pts) => {
      setDrawUndo((u) => [...u, pts]);
      setDrawRedo([]);
      return [...pts, snapped];
    });
  };

  const handleUndoPoint = () => {
    if (drawUndo.length === 0) return;
    const previous = drawUndo[drawUndo.length - 1];
    setDrawRedo((redoStack) => [...redoStack, drawPoints]);
    setDrawPoints(previous);
    setDrawUndo((undoStack) => undoStack.slice(0, -1));
  };

  const handleRedoPoint = () => {
    if (drawRedo.length === 0) return;
    const next = drawRedo[drawRedo.length - 1];
    setDrawUndo((undoStack) => [...undoStack, drawPoints]);
    setDrawPoints(next);
    setDrawRedo((redoStack) => redoStack.slice(0, -1));
  };

  // ---- Measurement mode ----

  const startMeasure = (mode: "distance" | "area") => {
    setDir((d) => (d.mode ? { ...d, mode: false } : d));
    // Measuring is mutually exclusive with drawing and spot-adding.
    setAdding(false);
    setDraft(null);
    setDrawMode(null);
    setDrawPoints([]);
    setDrawError("");
    setMeasurePoints([]);
    setMeasureUndo([]);
    setMeasureRedo([]);
    setMeasureMode((m) => (m === mode ? null : mode));
  };

  const cancelMeasure = () => {
    setMeasureMode(null);
    setMeasurePoints([]);
    setMeasureUndo([]);
    setMeasureRedo([]);
    setMeasureHover(null);
  };

  const handleMeasurePlace = (p: [number, number]) => {
    setMeasurePoints((pts) => {
      setMeasureUndo((u) => [...u, pts]);
      setMeasureRedo([]);
      return [...pts, p];
    });
  };

  const handleMeasureUndo = () => {
    if (measureUndo.length === 0) return;
    const previous = measureUndo[measureUndo.length - 1];
    setMeasureRedo((redoStack) => [...redoStack, measurePoints]);
    setMeasurePoints(previous);
    setMeasureUndo((undoStack) => undoStack.slice(0, -1));
  };

  const handleMeasureRedo = () => {
    if (measureRedo.length === 0) return;
    const next = measureRedo[measureRedo.length - 1];
    setMeasureUndo((undoStack) => [...undoStack, measurePoints]);
    setMeasurePoints(next);
    setMeasureRedo((redoStack) => redoStack.slice(0, -1));
  };

  const onMeasureHover = useCallback((p: [number, number] | null) => {
    setMeasureHover(p);
  }, []);

  // Live measurement readout for the current mode.
  const measureResult = useMemo(() => {
    if (!measureMode || measurePoints.length < 2) return null;
    if (measureMode === "distance") {
      return formatDistance(polylineLength(measurePoints), measureUnits);
    }
    if (measureMode === "area" && measurePoints.length >= 3) {
      return formatArea(polygonArea(measurePoints), measureUnits);
    }
    return null;
  }, [measureMode, measurePoints, measureUnits]);

  // Per-segment labels for the distance mode (each segment's length at its
  // midpoint), plus a live total line to the cursor.
  const measureSegments = useMemo(() => {
    if (measureMode !== "distance" || measurePoints.length < 2) return [];
    const segs: { midpoint: [number, number]; label: string }[] = [];
    for (let i = 1; i < measurePoints.length; i++) {
      segs.push({
        midpoint: segmentMidpoint(measurePoints[i - 1], measurePoints[i]),
        label: formatDistance(
          haversineDistance(measurePoints[i - 1], measurePoints[i]),
          measureUnits
        ),
      });
    }
    return segs;
  }, [measureMode, measurePoints, measureUnits]);

  // Persisting a finished measurement: distance → route, area → zone. Uses the
  // same validation/simplification as the draw form and the map's accent colour.
  const saveMeasurement = async (type: "zone" | "route") => {
    const label = type === "zone" ? "Measured area" : "Measured path";
    if (!activeMap) return;
    if (!canContribute) {
      setDrawError("You must be signed in to save a " + type + ".");
      return;
    }
    // The same validation and simplification as the draw form: a measured
    // bowtie must not be saved as a zone.
    const invalid = validateShape(
      type === "zone" ? "polygon" : "route",
      measurePoints
    );
    if (invalid) {
      setDrawError(invalid);
      return;
    }
    const points = simplifyPath(dedupePoints(measurePoints), 1.5);
    try {
      if (type === "zone") {
        const auto = autoZoneValue(points);
        await addZone({
          mapId: activeMap._id,
          name: label,
          shape: "polygon",
          points,
          color: activeMap.accentColor ?? DEFAULT_MARKER.color,
          description: "Created from a map measurement.",
          value: auto?.value ?? null,
          valueCount: auto?.count ?? null,
          valueUpdatedAt: auto ? new Date().toISOString() : null,
        });
      } else {
        await addRoute({
          mapId: activeMap._id,
          name: label,
          points,
          color: activeMap.accentColor ?? DEFAULT_MARKER.color,
          description: "Created from a map measurement.",
        });
      }
      cancelMeasure();
    } catch (err) {
      console.error("saveMeasurement failed:", err);
      setDrawError((err as Error).message || `Could not save ${type}.`);
    }
  };

  const saveDraw = async (type: DrawKind) => {
    setDrawError("");
    const name = drawName.trim();
    const label = type === "circle" ? "circle" : type === "zone" ? "zone" : "route";
    if (!name) {
      setDrawError(`Give the ${label} a name.`);
      return;
    }
    if (!canContribute) {
      setDrawError("You must be signed in to add a " + label + ".");
      return;
    }
    if (!activeMap) {
      setDrawError(
        "No map selected. Pick a map from the dropdown before adding a " + label + "."
      );
      return;
    }

    const valueNum = drawValue.trim() === "" ? null : Number(drawValue);
    const countNum = drawCount.trim() === "" ? null : Math.round(Number(drawCount));
    const hasValue = valueNum !== null && Number.isFinite(valueNum);
    const countValue =
      countNum !== null && Number.isFinite(countNum) && countNum >= 0
        ? countNum
        : null;

    try {
      // ---- Circle: centre + a radius in metres ----
      if (type === "circle") {
        if (!drawCenter) {
          setDrawError("Click the map to place the circle's centre.");
          return;
        }
        const radius = Number(drawRadius);
        if (!Number.isFinite(radius) || radius < 10 || radius > 50_000) {
          setDrawError("Set a radius between 10 m and 50 km (click the edge or type it).");
          return;
        }
        // Nobody typed a value: average the map's metric from the spots inside.
        const stats = aggregateZoneValues(
          [{ _id: "draft", center: drawCenter, radius }],
          spots,
          avgBySpot,
          CHOROPLETH_METRIC
        ).get("draft");
        if (drawEditing) {
          await updateZone(drawEditing.id, {
            name,
            description: drawDesc.trim() || null,
            color: drawColor,
            center: drawCenter,
            radius,
            value: hasValue ? valueNum : stats?.value ?? null,
            valueCount: countValue ?? stats?.count ?? null,
          });
        } else {
          await addZone({
            mapId: activeMap._id,
            name,
            shape: "circle",
            center: drawCenter,
            radius,
            color: drawColor,
            description: drawDesc.trim() || null,
            value: hasValue ? valueNum : stats?.value ?? null,
            valueCount: countValue ?? stats?.count ?? null,
            valueUpdatedAt:
              hasValue || stats ? new Date().toISOString() : null,
          });
        }
        cancelDraw();
        return;
      }

      // ---- Polygon / route: enough points, no crossing, a sane size ----
      const points = dedupePoints(drawPoints);
      const invalid = validateShape(type === "zone" ? "polygon" : "route", points);
      if (invalid) {
        setDrawError(invalid);
        return;
      }
      // Dense outlines are simplified to ~1.5 m, so a long click-storm is
      // stored as a handful of points instead of hundreds.
      const finalPoints = simplifyPath(points, 1.5);

      if (type === "zone") {
        // Nobody typed a value: fill it from the spots inside the new zone so
        // the stored doc matches the overlay from the first render.
        const auto = hasValue
          ? null
          : aggregateZoneValues(
              [{ _id: "draft", points: finalPoints }],
              spots,
              avgBySpot,
              CHOROPLETH_METRIC
            ).get("draft");
        const patch = {
          name,
          description: drawDesc.trim() || null,
          color: drawColor,
          points: finalPoints,
          value: hasValue ? valueNum : auto?.value ?? null,
          valueCount: countValue ?? auto?.count ?? null,
        };
        if (drawEditing) {
          await updateZone(drawEditing.id, patch);
        } else {
          await addZone({
            mapId: activeMap._id,
            shape: "polygon",
            ...patch,
            valueUpdatedAt:
              hasValue || auto ? new Date().toISOString() : null,
          });
        }
      } else {
        const patch = {
          name,
          description: drawDesc.trim() || null,
          color: drawColor,
          points: finalPoints,
        };
        if (drawEditing) {
          await updateRoute(drawEditing.id, patch);
        } else {
          await addRoute({ mapId: activeMap._id, ...patch });
        }
      }
      cancelDraw();
    } catch (err) {
      console.error("saveDraw failed:", err);
      setDrawError(
        (err as Error).message?.includes("not-configured")
          ? "The database is not configured. Check MONGODB_URI / MONGODB_TIMEOUT_MS."
          : (err as Error).message ||
              `Could not add ${label}. The database may be unreachable.`
      );
    }
  };

  // ---- Zones & routes picked on the map ----

  const shapeEditable =
    !!shapeSelected &&
    !!userId &&
    (shapeSelected.doc.createdBy === userId ||
      activeMap?.ownerId === userId);

  const openShape = useCallback(
    (kind: "zone" | "route", doc: Zone | Route) => {
      setSelected(null);
      setDrawMode(null);
      setShapeSelected({ kind, doc });
      setShapeDraft({ ...doc });
      setShapeError("");
      setShapeConfirmDelete(false);
    },
    []
  );

  const saveShape = async () => {
    if (!shapeSelected || !shapeDraft) return;
    const { kind, doc } = shapeSelected;
    const name = shapeDraft.name.trim();
    if (!name) {
      setShapeError(`Give the ${kind} a name.`);
      return;
    }
    if (kind === "zone" && (shapeDraft as Zone).shape === "circle") {
      const radius = Number((shapeDraft as Zone).radius);
      if (!Number.isFinite(radius) || radius < 10 || radius > 50_000) {
        setShapeError("Set a radius between 10 m and 50 km.");
        return;
      }
    }
    setShapeBusy(true);
    setShapeError("");
    try {
      const updated =
        kind === "zone"
          ? await updateZone(doc._id!, {
              name,
              description: (shapeDraft as Zone).description ?? null,
              color: (shapeDraft as Zone).color ?? null,
              value: Number.isFinite((shapeDraft as Zone).value)
                ? ((shapeDraft as Zone).value as number)
                : null,
              valueCount: Number.isFinite((shapeDraft as Zone).valueCount)
                ? ((shapeDraft as Zone).valueCount as number)
                : null,
              ...((shapeDraft as Zone).shape === "circle" &&
              typeof (shapeDraft as Zone).radius === "number"
                ? { radius: (shapeDraft as Zone).radius as number }
                : {}),
            })
          : await updateRoute(doc._id!, {
              name,
              description: (shapeDraft as Route).description ?? null,
              color: (shapeDraft as Route).color ?? null,
            });
      if (!updated) {
        setShapeError("Could not save this shape.");
        return;
      }
      setShapeSelected({ kind, doc: updated });
      setShapeDraft({ ...updated });
    } catch (err) {
      setShapeError((err as Error).message || "Could not save this shape.");
    } finally {
      setShapeBusy(false);
    }
  };

  const redrawShape = () => {
    if (!shapeSelected) return;
    const { kind, doc } = shapeSelected;
    const mode: DrawKind =
      kind === "route"
        ? "route"
        : (doc as Zone).shape === "circle"
          ? "circle"
          : "zone";
    startDraw(mode, { id: doc._id! });
  };

  const deleteShape = async () => {
    if (!shapeSelected) return;
    setShapeBusy(true);
    setShapeError("");
    try {
      if (shapeSelected.kind === "zone") {
        await deleteZone(shapeSelected.doc._id!);
      } else {
        await deleteRoute(shapeSelected.doc._id!);
      }
      closeShape();
    } catch (err) {
      setShapeError((err as Error).message || "Could not remove this shape.");
    } finally {
      setShapeBusy(false);
    }
  };

  const toggleShapeHidden = async () => {
    if (!shapeSelected || !shapeDraft) return;
    setShapeBusy(true);
    setShapeError("");
    const hidden = !shapeDraft.hidden;
    try {
      if (shapeSelected.kind === "zone") {
        await setZoneHidden(shapeSelected.doc._id!, hidden);
      } else {
        await setRouteHidden(shapeSelected.doc._id!, hidden);
      }
      setShapeDraft({ ...shapeDraft, hidden });
      setShapeSelected({
        kind: shapeSelected.kind,
        doc: { ...shapeSelected.doc, hidden },
      });
    } catch (err) {
      setShapeError((err as Error).message || "Could not change visibility.");
    } finally {
      setShapeBusy(false);
    }
  };

  const moderateShape = async (moderation: "approved" | "rejected") => {
    if (!shapeSelected || !shapeDraft) return;
    setShapeBusy(true);
    setShapeError("");
    try {
      if (shapeSelected.kind === "zone") {
        await moderateZone(shapeSelected.doc._id!, moderation);
      } else {
        await moderateRoute(shapeSelected.doc._id!, moderation);
      }
      setShapeDraft({ ...shapeDraft, moderation });
      setShapeSelected({
        kind: shapeSelected.kind,
        doc: { ...shapeSelected.doc, moderation },
      });
    } catch (err) {
      setShapeError((err as Error).message || "Could not moderate this shape.");
    } finally {
      setShapeBusy(false);
    }
  };

  const handleAddSpot = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setAddError("");
    if (!activeMap || !draft || !newName.trim()) return;
    if (!canContribute) {
      setAddError("You must be signed in to add a spot.");
      return;
    }
    if (mapFrozen) {
      setAddError("Submissions are frozen for this map.");
      return;
    }
    // Map-level required fields.
    const reqFields = activeMap.requireSpotFields ?? [];
    const missing = reqFields.filter((f) => {
      switch (f) {
        case "street": return !newStreet.trim();
        case "city": return !newCity.trim();
        case "priceLevel": return newPriceLevel === null;
        case "hoursNote": return !newHoursNote.trim();
        case "tags": return !newTagsText.trim();
        case "tip": return !newTip.trim();
        default: return false;
      }
    });
    if (missing.length > 0) {
      setAddError(`Missing required field(s): ${missing.join(", ")}`);
      return;
    }
    if (activeMap.allowDuplicateSpots === false && duplicateWarning) {
      setAddError(duplicateWarning);
      return;
    }
    try {
      const spot = await addSpot({
        mapId: activeMap._id,
        name: newName.trim(),
        street: newStreet.trim(),
        city: newCity.trim(),
        zip: 0,
        lat: draft[0],
        lng: draft[1],
        createdBy: userId,
        marker: pickMarkerEmoji,
        markerColor: pickMarkerColor,
        priceLevel: newPriceLevel,
        hoursNote: newHoursNote.trim(),
        tags: newTagsText.split(",").map((t) => t.trim()).filter(Boolean).slice(0, 8),
        tip: newTip.trim(),
        status: activeMap.defaultSpotStatus ?? "unknown",
      });
      setNewName("");
      setNewStreet("");
      setNewCity("");
      setNewPriceLevel(null);
      setNewHoursNote("");
      setNewTagsText("");
      setNewTip("");
      setAdding(false);
      setDraft(null);
      if (spot) {
        // The create response already carries the full spot, so the details
        // popup opens immediately with its data — no extra request.
        openSpot(spot);
        if (activeMap.requireApproval !== false) {
          setSubmitMsg("Your spot has been submitted and is pending review.");
          setTimeout(() => setSubmitMsg(null), 5000);
        }
      }
    } catch (err) {
      setAddError(
        (err as Error).message?.includes("not-configured")
          ? "The database is not configured. Check MONGODB_URI / MONGODB_TIMEOUT_MS."
          : (err as Error).message || "Could not add spot. The database may be unreachable."
      );
    }
  };

  // Stable, shareable URL for a map. Uses the slug permalink
// (`/map/<slug>`) and falls back to the document id for maps without one.
  const buildPermalink = (map: { _id: string; slug?: string | null } | null, includeView: boolean) => {
    const origin = window.location.origin;
    const slugBase = map?.slug
      ? `${origin}/map/${encodeURIComponent(map.slug)}`
      : null;
    const idBase = map ? `${origin}/map?map=${encodeURIComponent(map._id)}` : null;
    const base = slugBase ?? idBase ?? `${origin}/map`;
    const view = includeView
      ? `${(slugBase ? "?" : "&")}lat=${mapCenter[0].toFixed(5)}&lng=${mapCenter[1].toFixed(
          5
        )}&zoom=${mapZoom}`
      : "";
    return base + view;
  };

  const copyViewLink = async () => {
    try {
      await navigator.clipboard.writeText(buildPermalink(activeMap, true));
      setViewCopied(true);
      setTimeout(() => setViewCopied(false), 2000);
    } catch {
      setViewCopied(false);
    }
  };

  const copyMapLink = async () => {
    try {
      await navigator.clipboard.writeText(buildPermalink(activeMap, false));
      setMapLinkCopied(true);
      setTimeout(() => setMapLinkCopied(false), 2000);
    } catch {
      setMapLinkCopied(false);
    }
  };

  const centerOnMe = () => {
    const set = (c: [number, number]) => {
      setUserLocation(c);
      viewTargetRef.current = { center: c, zoom: 15 };
    };
    if (userLocation) {
      set(userLocation);
    } else if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => set([pos.coords.latitude, pos.coords.longitude]),
        () => {}
      );
    }
  };

  // While placing a spot or drawing a shape, the form only opens once the
  // minimum points are in — on a phone it covers the map that is tapped.
  const drawReady =
    !!drawMode &&
    (drawMode === "circle"
      ? !!drawCenter
      : drawPoints.length >= (drawMode === "zone" ? 3 : 2));
  const formCardOpen = (adding && !!draft) || drawReady || !!measureMode;

  // Live size of the shape being drawn, shown as a chip in the form.
  const drawSizeLabel = useMemo(() => {
    if (drawMode === "circle") {
      const r = Number(drawRadius);
      return r > 0 ? formatDistance(r, mapUnits) : "circle";
    }
    if (!drawMode || drawPoints.length < 2) return null;
    if (drawMode === "route") return formatDistance(polylineLength(drawPoints), mapUnits);
    return drawPoints.length >= 3 ? formatArea(polygonArea(drawPoints), mapUnits) : null;
  }, [drawMode, drawPoints, drawRadius, mapUnits]);

  // Spots inside the new zone that already sit in another zone — they count in
  // each zone's average, so say so before it is saved.
  const overlapNote = useMemo(() => {
    if (drawMode !== "zone" && drawMode !== "circle") return null;
    const candidate =
      drawMode === "circle"
        ? drawCenter && Number(drawRadius) >= 10
          ? { center: drawCenter, radius: Number(drawRadius) }
          : null
        : drawPoints.length >= 3
          ? { points: drawPoints }
          : null;
    if (!candidate) return null;
    const count = overlappingZones(zones, candidate, spots);
    if (count === 0) return null;
    return `${count} spot${count === 1 ? "" : "s"} here already fall${
      count === 1 ? "s" : ""
    } inside another zone — they count in each zone's average.`;
  }, [drawMode, drawCenter, drawRadius, drawPoints, zones, spots]);

  return (
    <div
      className={`map-container ${drawMode || measureMode ? "drawing" : ""} ${selected ? "spot-open" : ""} ${shapeSelected ? "shape-open" : ""} ${layersOpen ? "layers-open" : ""} ${adding || drawMode || measureMode ? "form-open" : ""} ${formCardOpen ? "form-card-open" : ""} ${measureMode || dir.mode ? "measure-open" : ""}`}
    >
      {/* Screen readers hear a saved contribution or a drawing error, which
          otherwise only show up as a visual message on the map. */}
      <div className="sr-only" role="status" aria-live="polite">
        {submitMsg || drawError}
      </div>

      {maps.length > 0 && (
        <div id="map-buttons" className="buttons">
          <select
            className="map-select"
            value={selected?.mapId || activeMap?._id || ""}
            onChange={(e) => {
              const id = e.target.value;
              const m = maps.find((x) => x._id === id);
              selectMap(id);
              if (m) router.replace(buildPermalink(m, true));
            }}
          >
            {(maps as Array<{ _id: string; title: string; mapEmoji?: string | null }>).map((m) => (
              <option key={m._id} value={m._id}>
                {m.mapEmoji ? `${m.mapEmoji} ` : ""}
                {m.title}
              </option>
            ))}
          </select>
          {activeMap && (
            <button
              type="button"
              className="map-ctrl-btn"
              onClick={copyMapLink}
              title="Copy permanent link to this map"
            >
              <IconLink size={16} />
              {mapLinkCopied ? "Copied!" : "Copy link"}
            </button>
          )}
        </div>
      )}

      {showRail && (
      <div className="map-rail">
        <div className="map-rail-group">
          <button
            id="measure-area-fab"
            type="button"
            className={`rail-btn ${measureMode === "area" ? "cancel" : ""}`}
            onClick={() => startMeasure("area")}
            title="Measure the area of a drawn shape"
            aria-label="Measure area"
          >
            {measureMode === "area" ? (
              <IconX size={15} />
            ) : (
              <IconRuler size={15} />
            )}
            <span className="rail-btn-label">
              {measureMode === "area" ? "Cancel" : "Measure area"}
            </span>
          </button>

          <button
            id="measure-distance-fab"
            type="button"
            className={`rail-btn ${measureMode === "distance" ? "cancel" : ""}`}
            onClick={() => startMeasure("distance")}
            title="Measure the distance between points"
            aria-label="Measure distance"
          >
            {measureMode === "distance" ? (
              <IconX size={15} />
            ) : (
              <IconRuler size={15} />
            )}
            <span className="rail-btn-label">
              {measureMode === "distance" ? "Cancel" : "Measure distance"}
            </span>
          </button>

          <button
            id="directions-fab"
            type="button"
            className={`rail-btn ${dir.mode ? "cancel" : ""}`}
            onClick={startDirections}
            title="Automatic road directions between two points"
            aria-label={dir.mode ? "Cancel directions" : "Directions"}
          >
            {dir.mode ? (
              <IconX size={15} />
            ) : (
              <IconDirections size={15} />
            )}
            <span className="rail-btn-label">
              {dir.mode ? "Cancel" : "Directions"}
            </span>
          </button>

          <button
            id="add-route-fab"
            type="button"
            className={`rail-btn ${drawMode === "route" ? "cancel" : ""}`}
            disabled={maps.length === 0 || !canStartDraw}
            onClick={() => startDraw("route")}
            title={maps.length === 0 ? "Create a map first (Map Admin) to add routes" : "Draw a route (path) on the map"}
            aria-label="Add route"
          >
            {drawMode === "route" ? (
              <IconX size={15} />
            ) : (
              <IconPolyline size={15} />
            )}
            <span className="rail-btn-label">
              {drawMode === "route" ? "Cancel" : "Add route"}
            </span>
          </button>

          <button
            id="add-zone-fab"
            type="button"
            className={`rail-btn ${drawMode === "zone" ? "cancel" : ""}`}
            disabled={maps.length === 0 || !canStartDraw}
            onClick={() => startDraw("zone")}
            title={maps.length === 0 ? "Create a map first (Map Admin) to add zones" : "Draw a zone (area) on the map"}
            aria-label="Add zone"
          >
            {drawMode === "zone" ? (
              <IconX size={15} />
            ) : (
              <IconPolygon size={15} />
            )}
            <span className="rail-btn-label">
              {drawMode === "zone" ? "Cancel" : "Add zone"}
            </span>
          </button>

          <button
            id="add-circle-fab"
            type="button"
            className={`rail-btn ${drawMode === "circle" ? "cancel" : ""}`}
            disabled={maps.length === 0 || !canStartDraw}
            onClick={() => startDraw("circle")}
            title={maps.length === 0 ? "Create a map first (Map Admin) to add circles" : "Draw a circle zone (centre + radius)"}
            aria-label="Add circle"
          >
            {drawMode === "circle" ? (
              <IconX size={15} />
            ) : (
              <IconCircle size={15} />
            )}
            <span className="rail-btn-label">
              {drawMode === "circle" ? "Cancel" : "Add circle"}
            </span>
          </button>
        </div>

        <button
          id="add-fab"
          type="button"
          className={`rail-btn rail-btn-primary ${adding ? "cancel" : ""}`}
          disabled={maps.length === 0}
          onClick={() => {
            setAddError("");
            cancelDraw();
            cancelMeasure();
            setDir((d) => (d.mode ? { ...d, mode: false } : d));
            if (mapFrozen) {
              setAddError("Submissions are frozen for this map.");
              return;
            }
            if (!canContribute) {
              setAddError("You must be signed in to add a spot.");
              return;
            }
            setAdding((a) => !a);
          }}
          title={maps.length === 0 ? "Create a map first (Map Admin) to add spots" : undefined}
          aria-label={adding ? "Cancel adding a spot" : "Add spot"}
        >
          {adding ? <IconX size={16} /> : <IconPlus size={16} />}
          <span className="rail-btn-label">
            {adding ? "Cancel" : "Add spot"}
          </span>
        </button>
      </div>
      )}

      {maps.length === 0 && !adding && (
        <div id="map-note">
          No maps available yet. Create your first map from <a href="/dashboard">your dashboard</a>.
        </div>
      )}

      {activeMap?.announcement && (
        <div
          id="map-note"
          className="map-announcement"
          style={{
            borderColor: activeMap.accentColor ?? DEFAULT_MARKER.color,
          }}
        >
          {activeMap.announcement}
        </div>
      )}

      {spotsView?.truncated && (
        <div id="map-spots-note">
          This view holds {spotsView.total} spots — zoom in to see them all.
        </div>
      )}

      {activeMap?.welcomeMessage && (
        <div
          id="map-note"
          className="map-welcome"
          style={{
            borderColor: activeMap.accentColor ?? DEFAULT_MARKER.color,
          }}
        >
          {activeMap.welcomeMessage}
        </div>
      )}

      {addError && (
        <div id="map-note-error">
          <strong>Could not add spot:</strong> {addError}
        </div>
      )}

      <MapToolbar
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        matchCount={q ? visibleSpots.length : 0}
        onOpenFirstMatch={openFirstMatch}
        onFitAll={fitAllSpots}
        fitDisabled={visibleSpots.length === 0}
        layersOpen={layersOpen}
        onToggleLayers={() => setLayersOpen((v) => !v)}
        mapStyle={mapStyle}
        setMapStyle={setMapStyle}
        onCenterOnMe={centerOnMe}
        onCopyView={copyViewLink}
        viewCopied={viewCopied}
      />

      {layersOpen && (
        <LayerPanel
          zones={zones}
          routes={routes}
          onOpenShape={openShape}
          showSpots={showSpots}
          setShowSpots={setShowSpots}
          showZones={showZones}
          setShowZones={setShowZones}
          showRoutes={showRoutes}
          setShowRoutes={setShowRoutes}
          choropleth={choropleth}
          setChoropleth={setChoropleth}
          hasChoroplethData={hasChoroplethData}
          heatmap={heatmap}
          setHeatmap={setHeatmap}
          heatmapReady={heatmapReady}
          rampName={choroplethRampName}
          setRampName={setChoroplethRampName}
          metric={CHOROPLETH_METRIC}
          onClose={() => setLayersOpen(false)}
        />
      )}

      {showFilters && (topTags.length > 0 || minRating > 0 || tagFilter) && (
        <div className="map-filter-bar">
          {topTags.length > 0 && (
            <div className="map-filter-chips">
              <span className="map-filter-label">Tags</span>
              {topTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  className={`map-filter-chip ${tagFilter === tag ? "active" : ""}`}
                  onClick={() => setTagFilter(tagFilter === tag ? null : tag)}
                >
                  #{tag}
                </button>
              ))}
              {tagFilter && (
                <button
                  type="button"
                  className="map-filter-clear"
                  onClick={() => setTagFilter(null)}
                >
                  Clear tags
                </button>
              )}
            </div>
          )}
          {topTags.length > 0 && <span className="map-filter-divider" />}
          <div className="map-rating-filter">
            <span className="map-filter-label">Min rating</span>
            {[0, 1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                className={`map-star-btn ${minRating === n ? "active" : ""}`}
                onClick={() => setMinRating(n)}
                title={n === 0 ? "Show all spots" : `Only spots rated ${n}★ or higher`}
              >
                {n === 0 ? "All" : `${n}★+`}
              </button>
            ))}
          </div>
        </div>
      )}

      {selected && bundle && (
        <SpotDetailPanel
          selected={selected}
          bundle={bundle}
          status={status}
          stale={selected ? isSpotStale(selected) : false}
          onVerify={handleVerify}
          onStatus={handleStatus}
          canSetStatus={activeMap?.allowStatusUpdates !== false}
          allowReports={activeMap?.allowReports !== false}
          userId={userId}
          allowReviews={activeMap?.allowReviews ?? true}
          allowComments={activeMap?.allowComments ?? true}
          allowPhotos={activeMap?.allowPhotos ?? true}
          requireLoginToReview={activeMap?.requireLoginToReview ?? false}
          editingSpot={editingSpot}
          setEditingSpot={setEditingSpot}
          startEditSpot={startEditSpot}
          handleSaveOwnSpot={handleSaveOwnSpot}
          editName={editName}
          setEditName={setEditName}
          editStreet={editStreet}
          setEditStreet={setEditStreet}
          editCity={editCity}
          setEditCity={setEditCity}
          editZip={editZip}
          setEditZip={setEditZip}
          editMarker={editMarker}
          setEditMarker={setEditMarker}
          editMarkerColor={editMarkerColor}
          setEditMarkerColor={setEditMarkerColor}
          editPriceLevel={editPriceLevel}
          setEditPriceLevel={setEditPriceLevel}
          editHoursNote={editHoursNote}
          setEditHoursNote={setEditHoursNote}
          editTagsText={editTagsText}
          setEditTagsText={setEditTagsText}
          editTip={editTip}
          setEditTip={setEditTip}
          editSpotError={editSpotError}
          editing={editing}
          setEditing={setEditing}
          reviewText={reviewText}
          setReviewText={setReviewText}
          reviewScore={reviewScore}
          setReviewScore={setReviewScore}
          handleSaveReview={handleSaveReview}
          handleVote={handleVote}
          handleDeleteReview={handleDeleteReview}
          handleEditReview={handleEditReview}
          commentDrafts={commentDrafts}
          setCommentDrafts={setCommentDrafts}
          replyTarget={replyTarget}
          setReplyTarget={setReplyTarget}
          handleComment={handleComment}
          handleDeleteComment={handleDeleteComment}
          spotPhotos={spotPhotos}
          photosLoading={photosLoading}
          handlePhoto={handlePhoto}
          reporting={reporting}
          setReporting={setReporting}
          reportReason={reportReason}
          setReportReason={setReportReason}
          reportDone={reportDone}
          setReportDone={setReportDone}
          handleDeleteSpot={handleDeleteSpot}
          onClose={() => setSelected(null)}
        />
      )}

      <MapContainer
        center={mapCenter}
        zoom={mapZoom}
        zoomSnap={0.5}
        zoomControl={false}
        scrollWheelZoom={scrollZoom}
        minZoom={activeMap?.minZoom ?? 3}
        maxZoom={activeMap?.maxZoom ?? 18}
        maxBounds={
          activeMap?.restrictPan && baseCenter
            ? [
                [baseCenter.lat - 25, baseCenter.lng - 30],
                [baseCenter.lat + 25, baseCenter.lng + 30],
              ]
            : undefined
        }
        style={{ height: "100%", width: "100%" }}
      >
        <ScrollZoom enabled={scrollZoom} />
        {showZoomControl && <ZoomControl position="topright" />}
        {activeMap?.showScale && <ScaleBar units={mapUnits} />}
        <TileLayer
          attribution={tiles.attribution}
          url={tiles.url}
          subdomains={tiles.subdomains}
          maxZoom={tiles.maxZoom}
        />
        {heatmap && heatPoints.length > 0 && <HeatOverlay points={heatPoints} />}
        {adding && (
          <MapClickHandler onPlace={(p) => setDraft(p)} />
        )}
        {drawMode && (
          <MapClickHandler onPlace={handleDrawPlace} />
        )}
        {measureMode && (
          <MapClickHandler onPlace={handleMeasurePlace} />
        )}
        {dir.mode && <MapClickHandler onPlace={handleDirectionPlace} />}
        {dir.mode && dir.from && (
          <CircleMarker
            center={dir.from}
            radius={7}
            pathOptions={{
              color: "#ffffff",
              weight: 3,
              fillColor: activeMap?.accentColor ?? DEFAULT_MARKER.color,
              fillOpacity: 1,
            }}
          >
            <Tooltip permanent direction="top" offset={[0, -8]} className="route-length-tip">
              A
            </Tooltip>
          </CircleMarker>
        )}
        {dir.mode && dir.to && (
          <CircleMarker
            center={dir.to}
            radius={7}
            pathOptions={{
              color: "#ffffff",
              weight: 3,
              fillColor: activeMap?.accentColor ?? DEFAULT_MARKER.color,
              fillOpacity: 1,
            }}
          >
            <Tooltip permanent direction="top" offset={[0, -8]} className="route-length-tip">
              B
            </Tooltip>
          </CircleMarker>
        )}
        {dir.mode && dirRoute && (
          <Polyline
            positions={dirRoute.points}
            pathOptions={{
              color: activeMap?.accentColor ?? DEFAULT_MARKER.color,
              weight: 4,
              opacity: 0.85,
            }}
          />
        )}
        {/* Zones: filled polygons or radius circles. Clicking one opens its
            details, where its creator (or a moderator) can edit or redraw it. */}
        {visibleZones.map((z) => {
          if (drawEditing?.kind !== "route" && drawEditing?.id === z._id) {
            return null;
          }
          const fill = zoneFillColor(z);
          const isValued = choropleth && Number.isFinite(z.value);
          const isSelected =
            shapeSelected?.kind === "zone" && shapeSelected.doc._id === z._id;
          const pathOptions = {
            color: isSelected
              ? "var(--ink)"
              : isValued
                ? fill
                : z.color || activeMap?.accentColor || DEFAULT_MARKER.color,
            fillColor: fill,
            fillOpacity: isValued ? 0.5 : 0.15,
            weight: isSelected ? 3 : 2,
            ...(isSelected ? { dashArray: "6 4" } : {}),
          };
          const onClick = () => openShape("zone", z);
          // While drawing/measuring/placing a spot the click belongs to that
          // gesture, not to the shape under the cursor.
          const handlers =
            drawMode || measureMode || adding ? undefined : { click: onClick };
          return z.shape === "circle" && z.center && z.radius ? (
            <Circle
              key={z._id}
              center={z.center}
              radius={z.radius}
              pathOptions={pathOptions}
              eventHandlers={handlers}
            >
              <Tooltip direction="top" offset={[0, -12]}>
                <SpotTooltip
                  name={z.name || "Zone"}
                  hint={z.description || undefined}
                  extra={[
                    isValued && typeof z.value === "number" ? `Value: ${z.value}` : null,
                    formatDistance(z.radius, mapUnits),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                />
              </Tooltip>
            </Circle>
          ) : z.points && z.points.length >= 3 ? (
            <Polygon
              key={z._id}
              positions={z.points}
              pathOptions={pathOptions}
              eventHandlers={handlers}
            >
              <Tooltip direction="top" offset={[0, -12]}>
                <SpotTooltip
                  name={z.name || "Zone"}
                  hint={z.description || undefined}
                  extra={[
                    isValued && typeof z.value === "number" ? `Value: ${z.value}` : null,
                    formatArea(polygonArea(z.points ?? []), mapUnits),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                />
              </Tooltip>
            </Polygon>
          ) : null;
        })}
        {/* Routes: polylines, direction arrows, and their length when picked */}
        {visibleRoutes.map((r) => {
          if (!r.points || r.points.length < 2) return null;
          if (drawEditing?.kind === "route" && drawEditing.id === r._id) {
            return null;
          }
          const color = r.color || activeMap?.accentColor || DEFAULT_MARKER.color;
          const isSelected =
            shapeSelected?.kind === "route" && shapeSelected.doc._id === r._id;
          return (
            <Polyline
              key={r._id}
              positions={r.points}
              pathOptions={{
                color,
                weight: isSelected ? 4 : 3,
                opacity: 0.8,
                ...(isSelected ? { dashArray: "8 6" } : {}),
              }}
              eventHandlers={
                drawMode || measureMode || adding
                  ? undefined
                  : { click: () => openShape("route", r) }
              }
            >
              <Tooltip direction="top" offset={[0, -12]}>
                <SpotTooltip
                  name={r.name || "Route"}
                  hint={r.description || undefined}
                  extra={formatDistance(polylineLength(r.points), mapUnits)}
                />
              </Tooltip>
            </Polyline>
          );
        })}
        {visibleRoutes.map((r) =>
          r.points &&
          r.points.length >= 2 &&
          !(drawEditing?.kind === "route" && drawEditing.id === r._id) ? (
            routeArrows && (
            <RouteArrows
              key={`${r._id}-arrows`}
              id={r._id}
              points={r.points}
              color={r.color || activeMap?.accentColor || DEFAULT_MARKER.color}
            />
            )
          ) : null
        )}
        {shapeSelected?.kind === "route" &&
          (shapeSelected.doc as Route).points &&
          (shapeSelected.doc as Route).points!.length >= 2 && (
            <CircleMarker
              center={
                (shapeSelected.doc as Route).points![
                  Math.floor((shapeSelected.doc as Route).points!.length / 2)
                ]
              }
              radius={2}
              pathOptions={{ opacity: 0, fillOpacity: 0 }}
            >
              <Tooltip
                permanent
                direction="top"
                offset={[0, -6]}
                className="route-length-tip"
              >
                {formatDistance(
                  polylineLength((shapeSelected.doc as Route).points ?? []),
                  mapUnits
                )}
              </Tooltip>
            </CircleMarker>
          )}
        {/* Zone names on the map (a map creator option): a small pill at
            each zone's centre, which opens the zone's panel on click. */}
        {zoneLabels &&
          visibleZones.map((z) => {
            const at = zoneLabelPoint(z);
            if (!at || !z.name) return null;
            return (
              <Marker
                key={`zone-label-${z._id}`}
                position={at}
                icon={zoneLabelIcon(z.name)}
                keyboard={false}
                eventHandlers={{ click: () => openShape("zone", z) }}
              />
            );
          })}
        {activeMap?.enableClustering || spots.length > 500 ? (
          <MarkerClusterGroup>
            {visibleSpots.map((s) => {
              const base = resolveMarker(s.marker);
              return (
                <Marker
                  key={s._id}
                  position={[s.lat, s.lng]}
                  icon={spotIconFor(
                    base.emoji,
                    s.markerColor ?? base.color ?? activeMap?.defaultMarkerColor ?? DEFAULT_MARKER.color,
                    selected?._id === s._id,
                    pinSize,
                    pinShape,
                    statusRings ? s.status ?? "unknown" : null
                  )}
                  eventHandlers={{ click: (e) => openSpotFromMarker(s, e) }}
                >
                  <SpotMarkerTooltip
                    spot={s}
                    score={avgBySpot.get(s._id ?? "") ?? null}
                    labels={labelsOn}
                  />
                </Marker>
              );
            })}
          </MarkerClusterGroup>
        ) : (
          visibleSpots.map((s) => {
            const base = resolveMarker(s.marker);
            return (
              <Marker
                key={s._id}
                position={[s.lat, s.lng]}
                icon={spotIconFor(
                  base.emoji,
                  s.markerColor ?? base.color ?? activeMap?.defaultMarkerColor ?? DEFAULT_MARKER.color,
                  selected?._id === s._id,
                  pinSize,
                  pinShape,
                  statusRings ? s.status ?? "unknown" : null
                )}
                eventHandlers={{ click: (e) => openSpotFromMarker(s, e) }}
              >
                <SpotMarkerTooltip
                  spot={s}
                  score={avgBySpot.get(s._id ?? "") ?? null}
                  labels={labelsOn}
                />
              </Marker>
            );
          })
        )}
        {draft && (
          <Marker
            position={draft}
            icon={spotIconFor(pickMarkerEmoji, getMarkerColor(pickMarkerColor))}
          >
            <Tooltip permanent direction="top" offset={[0, -16]}>
              <SpotTooltip name="New spot" hint="Click anywhere to move" />
            </Tooltip>
          </Marker>
        )}
        {/* Zone/route drawing preview */}
        {drawMode === "zone" && drawPoints.length === 2 && (
          <Polyline
            positions={drawPoints}
            pathOptions={{ color: drawColor, weight: 2, dashArray: "6 4", opacity: 0.7 }}
          />
        )}
        {drawMode === "zone" && drawPoints.length >= 3 && (
          <Polygon
            positions={[...drawPoints, drawPoints[0]]}
            pathOptions={{
              color: drawColor,
              weight: 2,
              dashArray: "6 4",
              fillColor: drawColor,
              fillOpacity: 0.12,
            }}
          />
        )}
        {drawMode === "route" && drawPoints.length >= 2 && (
          <Polyline
            positions={drawPoints}
            pathOptions={{ color: drawColor, weight: 3, dashArray: "6 4", opacity: 0.8 }}
          />
        )}
        {/* Circle preview: the centre and the radius being set */}
        {drawMode === "circle" && drawCenter && (
          <>
            <Circle
              center={drawCenter}
              radius={Math.max(10, Number(drawRadius) || 10)}
              pathOptions={{
                color: drawColor,
                weight: 2,
                dashArray: "6 4",
                fillColor: drawColor,
                fillOpacity: 0.12,
              }}
            />
            <CircleMarker
              center={drawCenter}
              radius={5}
              pathOptions={{
                color: "#fff",
                weight: 2,
                fillColor: drawColor,
                fillOpacity: 1,
              }}
            />
          </>
        )}
        {drawPoints.map((p, i) => (
          <CircleMarker
            key={i}
            center={p}
            radius={6}
            pathOptions={{
              color: "#fff",
              weight: 2,
              fillColor: drawColor,
              fillOpacity: 1,
            }}
          />
        ))}
        {/* Measurement preview */}
        {measureMode === "distance" && measurePoints.length >= 2 && (
          <Polyline
            positions={measurePoints}
            pathOptions={{ color: "#C99A5B", weight: 3, opacity: 0.85 }}
          />
        )}
        {measureMode === "area" && measurePoints.length >= 2 && (
          <Polyline
            positions={measurePoints}
            pathOptions={{ color: "#C99A5B", weight: 2, dashArray: "6 4", opacity: 0.7 }}
          />
        )}
        {measureMode === "area" && measurePoints.length >= 3 && (
          <Polygon
            positions={[...measurePoints, measurePoints[0]]}
            pathOptions={{
              color: "#C99A5B",
              weight: 2,
              fillColor: "#C99A5B",
              fillOpacity: 0.18,
            }}
          />
        )}
        {measurePoints.map((p, i) => (
          <CircleMarker
            key={i}
            center={p}
            radius={5}
            pathOptions={{
              color: "#fff",
              weight: 2,
              fillColor: "#C99A5B",
              fillOpacity: 1,
            }}
          />
        ))}
        {measureSegments.map((seg, i) => (
          <CircleMarker
            key={`seg-${i}`}
            center={seg.midpoint}
            radius={4}
            pathOptions={{
              color: "#C99A5B",
              weight: 1,
              fillColor: "#fff",
              fillOpacity: 1,
            }}
          >
            <Tooltip permanent direction="top" offset={[0, -10]} className="measure-live-tip">
              <span className="measure-live-label">{seg.label}</span>
            </Tooltip>
          </CircleMarker>
        ))}
        {measureMode &&
          measureHover &&
          measurePoints.length >= 1 &&
          // Skip the follow-mouse preview when the pointer sits on the last
          // placed point (right after a click it would read "0 m").
          haversineDistance(
            measurePoints[measurePoints.length - 1],
            measureHover
          ) > 1 && (
            <Polyline
              positions={[measurePoints[measurePoints.length - 1], measureHover]}
              pathOptions={{ color: "#C99A5B", weight: 2, dashArray: "4 4", opacity: 0.5 }}
            >
              <Tooltip permanent direction="top" offset={[0, -12]} className="measure-live-tip">
                <span className="measure-live-label">
                  {formatDistance(
                    haversineDistance(measurePoints[measurePoints.length - 1], measureHover),
                    measureUnits
                  )}
                </span>
              </Tooltip>
            </Polyline>
          )}
        {measureMode === "area" &&
          measureHover &&
          measurePoints.length >= 3 &&
          haversineDistance(measurePoints[measurePoints.length - 1], measureHover) > 1 && (
            <Polyline
              positions={[measureHover, measurePoints[0]]}
              pathOptions={{ color: "#C99A5B", weight: 2, dashArray: "4 4", opacity: 0.5 }}
            />
          )}
        {userLocation && !adding && (
          <Marker position={userLocation} icon={userIcon} />
        )}
        <ViewWatcher onMove={onMapMove} />
        <FitBounds points={fitRequest} pinSize={pinSize} />
        <SpotsInView
          truncated={mapData.spotsTruncated === true}
          onView={loadSpotsInView}
        />
        <FlyTo center={flyTargetRef.current} />
        <FlyToView target={viewTargetRef.current} />
        {measureMode && (
          <MapHoverHandler onHover={onMeasureHover} />
        )}
      </MapContainer>

      {showLegend && choropleth && choroplethRange && chloroplethValued.length > 0 && (
        <div className="choropleth-legend-wrap">
          <Legend
            title={CHOROPLETH_METRIC === "rating" ? "Avg rating" : "Price level"}
            min={choroplethRange.min}
            max={choroplethRange.max}
            ramp={choroplethRamp}
            footnote={`${chloroplethValued.length} zone${chloroplethValued.length === 1 ? "" : "s"} with data`}
          />
        </div>
      )}

      {dir.mode && (
        <div className="measure-card-wrap">
          <DirectionsCard
            profile={dir.profile}
            setProfile={(profile) => setDir((d) => ({ ...d, profile }))}
            fromLabel={dir.fromLabel}
            toLabel={dir.toLabel}
            route={dirRoute}
            loading={dirLoading}
            error={dirError}
            canSave={!!dirRoute && canContribute}
            units={mapUnits}
            onSave={saveDirections}
            onClear={() => {
              setDir((d) => ({
                ...d,
                from: null,
                to: null,
                fromLabel: null,
                toLabel: null,
              }));
              setDirRoute(null);
              setDirError("");
            }}
            onClose={() => {
              setDir((d) => ({ ...d, mode: false }));
              setDirRoute(null);
              setDirError("");
            }}
          />
        </div>
      )}

      {measureMode && (
        <div className="measure-card-wrap">
          <MeasureCard
            mode={measureMode}
            points={measurePoints}
            result={measureResult}
            canUndo={measureUndo.length > 0}
            canRedo={measureRedo.length > 0}
            units={measureUnits}
            setUnits={setMeasureUnits}
            canSave={Boolean(
              canContribute &&
                activeMap &&
                measurePoints.length >= (measureMode === "area" ? 3 : 2)
            )}
            error={measureMode ? drawError : undefined}
            onSaveAsZone={() => saveMeasurement("zone")}
            onSaveAsRoute={() => saveMeasurement("route")}
            onUndo={handleMeasureUndo}
            onRedo={handleMeasureRedo}
            onClear={() => setMeasurePoints([])}
            onClose={cancelMeasure}
          />
        </div>
      )}

      {adding && (
        <AddSpotForm
          newName={newName}
          setNewName={setNewName}
          newStreet={newStreet}
          setNewStreet={setNewStreet}
          newCity={newCity}
          setNewCity={setNewCity}
          pickMarkerEmoji={pickMarkerEmoji}
          pickMarkerColor={pickMarkerColor}
          setNewMarker={setNewMarker}
          setNewMarkerColor={setNewMarkerColor}
          setPriceLevel={setNewPriceLevel}
          setHoursNote={setNewHoursNote}
          setTagsText={setNewTagsText}
          setTip={setNewTip}
          suggestedTags={activeMap?.suggestedTags ?? ""}
          requireSpotFields={activeMap?.requireSpotFields ?? []}
          duplicateWarning={duplicateWarning}
          activeMap={activeMap}
          onSubmit={handleAddSpot}
          onCancel={() => {
            setAdding(false);
            setDraft(null);
            setAddError("");
          }}
          onTagSuggestion={(tag) =>
            setNewTagsText((prev) => (prev ? `${prev.replace(/,\s*$/, "")}, ` : "") + tag)
          }
        />
      )}

      {submitMsg && (
        <div className="map-submit-msg" style={{ borderColor: activeMap?.accentColor ?? DEFAULT_MARKER.color }}>
          {submitMsg}
        </div>
      )}

      {/* Phone-only nudge while the map is waiting for its first tap. */}
      {(adding || drawMode) && (
        <div className="map-hint-card">
          <span>
            {adding
              ? "Tap the map to place the new spot."
              : drawMode === "circle"
                ? drawCenter
                  ? "Tap a point on the edge to set the radius."
                  : "Tap the map to place the circle's centre."
                : drawMode === "route"
                  ? `Tap the map to place points — ${drawPoints.length} placed, need at least 2.`
                  : `Tap the map to place corners — ${drawPoints.length} placed, need at least 3.`}
          </span>
          <div className="map-hint-actions">
            {drawMode && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleUndoPoint}
                disabled={drawUndo.length === 0}
              >
                Undo point
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                if (adding) {
                  setAdding(false);
                  setDraft(null);
                  setAddError("");
                } else {
                  cancelDraw();
                }
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}

      {drawMode && (
        <DrawForm
          drawMode={drawMode}
          drawPoints={drawPoints}
          drawUndo={drawUndo}
          drawRedo={drawRedo}
          drawName={drawName}
          setDrawName={setDrawName}
          drawDesc={drawDesc}
          setDrawDesc={setDrawDesc}
          drawColor={drawColor}
          setDrawColor={setDrawColor}
          drawCenter={drawCenter}
          drawRadius={drawRadius}
          setDrawRadius={setDrawRadius}
          drawSize={drawSizeLabel}
          units={mapUnits}
          drawValue={drawValue}
          setDrawValue={setDrawValue}
          drawCount={drawCount}
          setDrawCount={setDrawCount}
          overlapNote={overlapNote}
          editing={!!drawEditing}
          drawError={drawError}
          handleUndoPoint={handleUndoPoint}
          handleRedoPoint={handleRedoPoint}
          cancelDraw={cancelDraw}
          saveDraw={saveDraw}
        />
      )}

      {shapeSelected && shapeDraft && (
        <ShapePanel
          units={mapUnits}
          kind={shapeSelected.kind}
          draft={shapeDraft}
          canEdit={shapeEditable}
          canModerate={shapeEditable && backendLive}
          busy={shapeBusy}
          error={shapeError}
          confirmingDelete={shapeConfirmDelete}
          onChange={(patch) =>
            setShapeDraft((prev) =>
              prev ? ({ ...prev, ...patch } as Zone | Route) : prev
            )
          }
          onSave={saveShape}
          onRedraw={redrawShape}
          onDelete={deleteShape}
          onToggleDeleteConfirm={() => setShapeConfirmDelete((c) => !c)}
          onToggleHidden={toggleShapeHidden}
          onApprove={() => moderateShape("approved")}
          onReject={() => moderateShape("rejected")}
          onClose={closeShape}
        />
      )}

      {spotsLoading && <p style={{ position: "absolute", top: "var(--header-h)", right: 10 }}>Loading spots…</p>}
    </div>
  );
}

function MapClickHandler({ onPlace }: { onPlace: (latlng: [number, number]) => void }) {
  const map = useMap();
  useEffect(() => {
    const handler = (e: L.LeafletMouseEvent) => onPlace([e.latlng.lat, e.latlng.lng]);
    map.on("click", handler);
    return () => {
      map.off("click", handler);
    };
  }, [map, onPlace]);
  return null;
}

function MapHoverHandler({ onHover }: { onHover: (latlng: [number, number] | null) => void }) {
  const map = useMap();
  useEffect(() => {
    const move = (e: L.LeafletMouseEvent) => onHover([e.latlng.lat, e.latlng.lng]);
    const out = () => onHover(null);
    map.on("mousemove", move);
    map.on("mouseout", out);
    return () => {
      map.off("mousemove", move);
      map.off("mouseout", out);
    };
  }, [map, onHover]);
  return null;
}
