import { NextResponse } from "next/server";
import { COLLECTIONS } from "@/lib/mongodb";
import { withDb, error } from "@/lib/api";
import { getAdminContext, canOnMap } from "@/lib/admin";
import { logActivity } from "@/lib/activity";
import { countParsed, parseGeoJson } from "@/lib/import";
import type { Spot, Zone, Route } from "@/lib/types";

// POST /api/admin/maps/import  { mapId, geojson }
// Adds the spots, zones and routes of a GeoJSON file (this app's own export,
// or a file from QGIS/geojson.io) to a map. Importing needs the "moderate"
// capability; everything arrives approved, because a moderator is adding it.
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    mapId?: unknown;
    geojson?: unknown;
  };
  const mapId = typeof body.mapId === "string" ? body.mapId : "";
  if (!mapId) return error("Missing mapId");

  const ctx = await getAdminContext(req);
  const perm = await canOnMap(ctx, mapId, "moderate");
  if (!perm.ok) return error(perm.reason || "Forbidden", 403);

  const parsed = parseGeoJson(body.geojson);
  if (countParsed(parsed) === 0) {
    return error("No spots, zones or routes were found in that GeoJSON.");
  }

  return withDb(async (db) => {
    const now = new Date().toISOString();
    const base = {
      mapId,
      createdBy: ctx.userId,
      createdAt: now,
      updatedAt: now,
      moderation: "approved" as const,
      hidden: false,
    };
    if (parsed.spots.length > 0) {
      await db
        .collection<Spot>(COLLECTIONS.spots)
        .insertMany(parsed.spots.map((spot) => ({ ...spot, ...base })));
    }
    if (parsed.zones.length > 0) {
      await db
        .collection<Zone>(COLLECTIONS.zones)
        .insertMany(parsed.zones.map((zone) => ({ ...zone, ...base })));
    }
    if (parsed.routes.length > 0) {
      await db
        .collection<Route>(COLLECTIONS.routes)
        .insertMany(parsed.routes.map((route) => ({ ...route, ...base })));
    }
    await logActivity({
      mapId,
      actorId: ctx.userId,
      action: "map.import",
      targetType: "map",
      targetId: mapId,
      detail: JSON.stringify({
        spots: parsed.spots.length,
        zones: parsed.zones.length,
        routes: parsed.routes.length,
      }),
    });
    return NextResponse.json({
      ok: true,
      imported: {
        spots: parsed.spots.length,
        zones: parsed.zones.length,
        routes: parsed.routes.length,
      },
    });
  });
}
