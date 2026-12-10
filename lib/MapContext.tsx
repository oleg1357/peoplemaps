"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useMemo,
  type ReactNode,
} from "react";
import { useMaps } from "@/sanity/lib/maps";
import type { MapDocument, Spot, Zone, Route } from "@/lib/types";
import {
  fetchMapData,
  createSpot,
  deleteSpot,
  createZone,
  createRoute,
  updateZone as updateZoneApi,
  deleteZone as deleteZoneApi,
  updateRoute as updateRouteApi,
  deleteRoute as deleteRouteApi,
  fetchSpotsInView,
  clearDataCache,
  backendLive,
  type MapData,
  type ZonePatch,
  type RoutePatch,
} from "@/lib/api-client";

interface MapContextValue {
  backendLive: boolean;
  maps: MapDocument[];
  mapsLoading: boolean;
  activeMap: MapDocument | null;
  selectMap: (id: string | null) => void;
  registerMap: (map: MapDocument) => void;
  mapData: MapData;
  spots: Spot[];
  zones: Zone[];
  routes: Route[];
  spotsLoading: boolean;
  reloadMapData: () => void;
  // Merges the spots inside a moving viewport into the loaded list (big maps
  // only load the spots in view; see MapData.spotsTruncated).
  loadSpotsInView: (bbox: [number, number, number, number]) => Promise<void>;
  // How many spots the last view held, and whether one view alone was more
  // than could be loaded at once (then zooming in is the way to see the rest).
  spotsView: { total: number; truncated: boolean } | null;
  patchMapData: (fn: (d: MapData) => MapData) => void;
  addSpot: (input: Omit<Spot, "_id" | "createdAt">) => Promise<Spot | null>;
  removeSpot: (spotId: string) => Promise<void>;
  addZone: (input: Omit<Zone, "_id" | "createdAt">) => Promise<{ zone: Zone; zones: Zone[] }>;
  addRoute: (input: Omit<Route, "_id" | "createdAt">) => Promise<{ route: Route; routes: Route[] }>;
  updateZone: (zoneId: string, patch: ZonePatch) => Promise<Zone | null>;
  deleteZone: (zoneId: string) => Promise<void>;
  updateRoute: (routeId: string, patch: RoutePatch) => Promise<Route | null>;
  deleteRoute: (routeId: string) => Promise<void>;
}

const MapContext = createContext<MapContextValue | null>(null);

const EMPTY_DATA: MapData = {
  spots: [],
  reviews: [],
  comments: [],
  photos: [],
  zones: [],
  routes: [],
};

export function MapProvider({ children }: { children: ReactNode }) {
  const { maps: publicMaps, loading: mapsLoading } = useMaps();
  // A map seeded from a permalink page (`/map/[slug]`) — kept out of the public
  // fetch so private/just-created maps are still selectable.
  const [seededMap, setSeededMap] = useState<MapDocument | null>(null);
  const [activeMapId, setActiveMapId] = useState<string | null>(null);
  const [mapData, setMapData] = useState<MapData>(EMPTY_DATA);
  const [spotsLoading, setSpotsLoading] = useState(false);
  const [spotsView, setSpotsView] = useState<MapContextValue["spotsView"]>(null);

  const maps = useMemo(() => {
    const source = publicMaps;
    return seededMap
      ? [seededMap, ...source.filter((m) => m._id !== seededMap._id)]
      : source;
  }, [seededMap, publicMaps]);

  const activeMap =
    maps.find((m) => m._id === activeMapId) ?? maps[0] ?? null;

  // Everything for the selected map arrives in one request.
  const reloadMapData = useCallback(async () => {
    if (!activeMapId) {
      setMapData(EMPTY_DATA);
      return;
    }
    setSpotsLoading(true);
    try {
      const data = await fetchMapData(activeMapId);
      setMapData(data);
    } catch {
      setMapData(EMPTY_DATA);
    } finally {
      setSpotsLoading(false);
    }
  }, [activeMapId]);

  useEffect(() => {
    reloadMapData();
  }, [reloadMapData]);

  // When maps load and nothing is selected yet, pick the first. Uses the
  // updater form so a deep link (`?map=…`) that selected a map in the same
  // commit is not overwritten by the fallback.
  useEffect(() => {
    if (maps.length === 0) return;
    setActiveMapId((current) => current ?? maps[0]._id);
  }, [maps]);

  const selectMap = useCallback((id: string | null) => {
    setActiveMapId(id);
  }, []);

  // Big maps load only the spots in view; each pan adds the spots that came
  // into view (merged by id, so panning back keeps them).
  const loadSpotsInView = useCallback(
    async (bbox: [number, number, number, number]) => {
      if (!activeMapId) return;
      try {
        const res = await fetchSpotsInView(activeMapId, bbox);
        setSpotsView({ total: res.total, truncated: res.truncated });
        setMapData((prev) => {
          const byId = new Map(prev.spots.map((spot) => [spot._id, spot]));
          for (const spot of res.spots) byId.set(spot._id, spot);
          return { ...prev, spots: [...byId.values()] };
        });
      } catch {
        // Keep what is already on the map; the next pan asks again.
      }
    },
    [activeMapId]
  );

  // Seeds a map (used by permalink/`/map/[slug]` pages so a private or
  // just-created map is selectable). Dedupes against the public list.
  const registerMap = useCallback((map: MapDocument) => {
    setActiveMapId(map._id);
    setSeededMap(map);
  }, []);

  // Local, request-free updates after a mutation (review added, status set, …).
  // The GET cache is dropped too, so the next full load of the map is honest.
  const patchMapData = useCallback((fn: (d: MapData) => MapData) => {
    clearDataCache();
    setMapData((prev) => fn(prev));
  }, []);

  const addSpot = useCallback(
    async (input: Omit<Spot, "_id" | "createdAt">) => {
      const res = await createSpot(input);
      clearDataCache();
      // The create response already contains the refreshed public list, so the
      // map updates without a second (follow-up) request.
      setMapData((prev) => ({ ...prev, spots: res.spots }));
      return res.spot;
    },
    []
  );

  const addZone = useCallback(
    async (input: Omit<Zone, "_id" | "createdAt">) => {
      const res = await createZone(input);
      clearDataCache();
      setMapData((prev) => ({ ...prev, zones: res.zones }));
      return res;
    },
    []
  );

  const addRoute = useCallback(
    async (input: Omit<Route, "_id" | "createdAt">) => {
      const res = await createRoute(input);
      clearDataCache();
      setMapData((prev) => ({ ...prev, routes: res.routes }));
      return res;
    },
    []
  );

  // Editing a shape the viewer drew (or moderates). The API returns the
  // refreshed public list, so one request keeps the map in step.
  const updateZone = useCallback(async (zoneId: string, patch: ZonePatch) => {
    const res = await updateZoneApi(zoneId, patch);
    if (!res) return null;
    clearDataCache();
    setMapData((prev) => ({ ...prev, zones: res.zones }));
    return res.zone;
  }, []);

  const deleteZone = useCallback(async (zoneId: string) => {
    try {
      const zones = await deleteZoneApi(zoneId);
      clearDataCache();
      setMapData((prev) => ({
        ...prev,
        zones: zones.length > 0 ? zones : prev.zones.filter((z) => z._id !== zoneId),
      }));
    } catch {
      // ignore — the shape stays on the map
    }
  }, []);

  const updateRoute = useCallback(async (routeId: string, patch: RoutePatch) => {
    const res = await updateRouteApi(routeId, patch);
    if (!res) return null;
    clearDataCache();
    setMapData((prev) => ({ ...prev, routes: res.routes }));
    return res.route;
  }, []);

  const deleteRoute = useCallback(async (routeId: string) => {
    try {
      const routes = await deleteRouteApi(routeId);
      clearDataCache();
      setMapData((prev) => ({
        ...prev,
        routes: routes.length > 0 ? routes : prev.routes.filter((r) => r._id !== routeId),
      }));
    } catch {
      // ignore — the shape stays on the map
    }
  }, []);

  const removeSpot = useCallback(async (spotId: string) => {
    try {
      await deleteSpot(spotId);
      clearDataCache();
      setMapData((prev) => {
        const spotReviewIds = prev.reviews
          .filter((r) => r.spotId === spotId)
          .map((r) => r._id);
        return {
          ...prev,
          spots: prev.spots.filter((s) => s._id !== spotId),
          reviews: prev.reviews.filter((r) => r.spotId !== spotId),
          comments: prev.comments.filter(
            (c) => !spotReviewIds.includes(c.reviewId)
          ),
          photos: prev.photos.filter((p) => p.spotId !== spotId),
        };
      });
    } catch {
      // ignore
    }
  }, []);

  const value: MapContextValue = useMemo(
    () => ({
      backendLive,
      maps,
      mapsLoading,
      activeMap,
      selectMap,
      registerMap,
      mapData,
      spots: mapData.spots,
      zones: mapData.zones,
      routes: mapData.routes,
      spotsLoading,
      reloadMapData,
      loadSpotsInView,
      spotsView,
      patchMapData,
      addSpot,
      removeSpot,
      addZone,
      addRoute,
      updateZone,
      deleteZone,
      updateRoute,
      deleteRoute,
    }),
    [maps, mapsLoading, activeMap, selectMap, registerMap, mapData, spotsLoading, reloadMapData, loadSpotsInView, spotsView, patchMapData, addSpot, removeSpot, addZone, addRoute, updateZone, deleteZone, updateRoute, deleteRoute]
  );

  return <MapContext.Provider value={value}>{children}</MapContext.Provider>;
}

export function useMapData(): MapContextValue {
  const ctx = useContext(MapContext);
  if (!ctx) throw new Error("useMapData must be used within MapProvider");
  return ctx;
}