import { COLLECTIONS } from "@/lib/mongodb";
import {
  withDb,
  json,
  error,
  isValidLatLng,
  publicContentFilter,
  rateLimitByIp,
  toObjectId,
  byIdFilter,
} from "@/lib/api";
import { getAdminContext, getMap, canContribute, canModerateMap, canDraw } from "@/lib/admin";
import { isBannedOnMap } from "@/lib/api";
import { logActivity } from "@/lib/activity";
import { applyAutoModeration } from "@/lib/moderation-rules";
import { hasValidColor } from "@/lib/markers-data";
import { polygonSelfIntersects, polygonArea, dedupePoints } from "@/lib/geo";
import type { Filter } from "mongodb";
import type { Zone } from "@/lib/types";

const MAX_NAME = 60;
const MAX_DESC = 300;
const MAX_VERTICES = 500;

function publicZonesQuery(mapId: string): Filter<Zone> {
  return publicContentFilter<Zone>(mapId);
}

// GET /api/zones?mapId=<mapId>
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const mapId = searchParams.get("mapId");
  if (!mapId) return error("Missing mapId");

  return withDb(async (db) => {
    const zones = await db
      .collection<Zone>(COLLECTIONS.zones)
      .find(publicZonesQuery(mapId))
      .sort({ createdAt: -1 })
      .toArray();
    return json(zones, {
      headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=600" },
    });
  });
}

// POST /api/zones  -> create a zone (polygon or circle)
export async function POST(req: Request) {
  const lim = await rateLimitByIp(req, 10, 60_000, "zones");
  if (!lim.ok) return error("Too many zone submissions. Try again shortly.", 429);
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return error("Invalid request body");

  const mapId = typeof body.mapId === "string" ? body.mapId : "";
  if (!mapId) return error("Missing mapId");
  const name = String(body.name ?? "").trim();
  if (!name || name.length > MAX_NAME) return error(`Zone requires a name (max ${MAX_NAME} chars).`);
  const description =
    typeof body.description === "string"
      ? body.description.slice(0, MAX_DESC)
      : null;
  const color =
    typeof body.color === "string" && hasValidColor(body.color)
      ? body.color
      : null;

  let value: number | null = null;
  if (body.value !== undefined && body.value !== null) {
    const parsed = typeof body.value === "number" ? body.value : Number(body.value);
    if (Number.isFinite(parsed)) value = parsed;
  }
  let valueCount: number | null = null;
  if (body.valueCount !== undefined && body.valueCount !== null) {
    const parsed =
      typeof body.valueCount === "number" ? body.valueCount : Number(body.valueCount);
    if (Number.isInteger(parsed) && parsed >= 0) valueCount = Math.min(parsed, 1_000_000);
  }
  const valueUpdatedAt =
    typeof body.valueUpdatedAt === "string" && body.valueUpdatedAt
      ? body.valueUpdatedAt.slice(0, 40)
      : null;

  const shape = body.shape;
  let points: [number, number][] | undefined;
  let center: [number, number] | undefined;
  let radius: number | undefined;

  if (shape === "polygon") {
    if (!Array.isArray(body.points) || body.points.length < 3) {
      return error("Polygon zones require at least 3 points.");
    }
    if (body.points.length > MAX_VERTICES) {
      return error(`Too many points (max ${MAX_VERTICES}).`);
    }
    points = polygonPoints(body.points) ?? undefined;
    if (!points) return error("Invalid zone outline.");
  } else if (shape === "circle") {
    if (!isValidLatLng(body.center)) return error("Circle zone requires a valid center.");
    radius = typeof body.radius === "number" ? body.radius : Number(body.radius);
    if (!Number.isFinite(radius) || radius <= 0 || radius > 1_000_000) {
      return error("Circle zone requires a valid positive radius (max 1,000,000 m).");
    }
    center = body.center;
  } else {
    return error("Zone shape must be 'polygon' or 'circle'.");
  }

  const ctx = await getAdminContext(req);
  const userId = ctx.userId;
  const map = await getMap(mapId);

  const contrib = await canContribute(ctx, map);
  if (!contrib.ok) return error(contrib.reason || "Forbidden", 403);

  const draw = await canDraw(ctx, map);
  if (!draw.ok) return error(draw.reason || "Forbidden", 403);

  let moderation: Zone["moderation"] = "pending";
  if (await canModerateMap(ctx, mapId).then((r) => r.ok)) {
    moderation = "approved";
  } else if (map && map.requireApproval === false) {
    moderation = "approved";
  }

  if (moderation === "pending") {
    const auto = await applyAutoModeration(mapId, { name, description });
    if (auto) moderation = auto;
  }

  const zone: Zone = {
    mapId,
    name,
    shape: shape as Zone["shape"],
    points,
    center,
    radius,
    color,
    description,
    value,
    valueCount,
    valueUpdatedAt,
    createdBy: userId,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    moderation,
    hidden: false,
  };

  return withDb(async (db) => {
    if (userId && (await isBannedOnMap(db, mapId, userId))) {
      return error("You are banned from contributing to this map.", 403);
    }
    const col = db.collection<Zone>(COLLECTIONS.zones);
    const result = await col.insertOne(zone);
    await logActivity({
      mapId,
      actorId: ctx.userId,
      action: "zone.create",
      targetType: "zone",
      targetId: result.insertedId.toString(),
      targetName: zone.name,
    });
    const zones = await col
      .find(publicZonesQuery(mapId))
      .sort({ createdAt: -1 })
      .toArray();
    return json({ zone: { ...zone, _id: result.insertedId }, zones }, { status: 201 });
  });
}


// Validate a polygon outline: enough points, real coordinates, no crossing and
// a sane area (shared with the client's draw form).
function polygonPoints(raw: unknown): [number, number][] | null {
  if (!Array.isArray(raw) || raw.length < 3 || raw.length > MAX_VERTICES) return null;
  for (const p of raw) {
    if (!isValidLatLng(p)) return null;
  }
  const points = dedupePoints(raw as [number, number][]);
  if (points.length < 3) return null;
  if (polygonSelfIntersects(points)) return null;
  const area = polygonArea(points);
  if (area < 100 || area > 1e10) return null;
  return points;
}

function validRadius(raw: unknown): number | null {
  const radius = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(radius) || radius <= 0 || radius > 1_000_000) return null;
  return radius;
}

// PATCH /api/zones -> edit a zone the viewer drew (or moderate it as a map
// moderator): its name/description/colour, its choropleth value, or its geometry.
export async function PATCH(req: Request) {
  const lim = await rateLimitByIp(req, 20, 60_000, "zones-edit");
  if (!lim.ok) return error("Too many edits. Try again shortly.", 429);
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return error("Invalid request body");
  const zoneId = typeof body.zoneId === "string" ? body.zoneId : "";
  if (!zoneId) return error("Missing zoneId");

  const ctx = await getAdminContext(req);
  if (!ctx.userId) return error("You must be signed in to edit a zone.", 401);
  const userId = ctx.userId;

  return withDb(async (db) => {
    const col = db.collection<Zone>(COLLECTIONS.zones);
    const oid = toObjectId(zoneId);
    const existing = await col.findOne(
      oid ? byIdFilter<Zone>(oid) : ({ _id: zoneId } as unknown as Filter<Zone>)
    );
    if (!existing) return error("Zone not found", 404);

    const moderator = await canModerateMap(ctx, existing.mapId).then((r) => r.ok);
    const creator = !!existing.createdBy && existing.createdBy === userId;
    if (!moderator && !creator) {
      return error("Only the person who drew this zone can edit it.", 403);
    }
    if (await isBannedOnMap(db, existing.mapId, userId)) {
      return error("You are banned from contributing to this map.", 403);
    }

    const set: Record<string, unknown> = {};
    if (body.name !== undefined) {
      const name = String(body.name).trim();
      if (!name || name.length > MAX_NAME) {
        return error(`Zone name must be 1-${MAX_NAME} characters.`);
      }
      set.name = name;
    }
    if (body.description !== undefined) {
      set.description =
        body.description === null ? null : String(body.description).slice(0, MAX_DESC);
    }
    if (body.color !== undefined) {
      set.color =
        typeof body.color === "string" && hasValidColor(body.color) ? body.color : null;
    }
    if (body.value !== undefined) {
      if (body.value === null) {
        set.value = null;
        set.valueUpdatedAt = null;
      } else {
        const parsed = typeof body.value === "number" ? body.value : Number(body.value);
        if (!Number.isFinite(parsed)) return error("Value must be a number.");
        set.value = parsed;
        set.valueUpdatedAt = new Date().toISOString();
      }
    }
    if (body.valueCount !== undefined) {
      if (body.valueCount === null) {
        set.valueCount = null;
      } else {
        const parsed =
          typeof body.valueCount === "number" ? body.valueCount : Number(body.valueCount);
        if (!Number.isInteger(parsed) || parsed < 0) {
          return error("Count must be a whole number of 0 or more.");
        }
        set.valueCount = Math.min(parsed, 1_000_000);
      }
    }

    // Geometry: a zone keeps its shape type, but its outline or circle can be
    // redrawn. Circles only take a new centre/radius, polygons a new outline.
    if (existing.shape === "circle") {
      if (body.center !== undefined || body.radius !== undefined) {
        const center = body.center !== undefined ? body.center : existing.center;
        if (!isValidLatLng(center)) return error("Circle zone requires a valid center.");
        const radius = validRadius(
          body.radius !== undefined ? body.radius : existing.radius
        );
        if (radius === null) return error("Circle zone requires a valid positive radius.");
        set.center = center;
        set.radius = radius;
        set.points = null;
      }
    } else if (body.points !== undefined) {
      const points = polygonPoints(body.points);
      if (!points) return error("Invalid zone outline.");
      set.points = points;
      set.center = null;
      set.radius = null;
    }

    if (Object.keys(set).length === 0) return error("Nothing to update");
    set.updatedAt = new Date().toISOString();

    await col.updateOne(
      oid ? byIdFilter<Zone>(oid) : ({ _id: zoneId } as unknown as Filter<Zone>),
      { $set: set }
    );
    await logActivity({
      mapId: existing.mapId,
      actorId: userId,
      action: "zone.edit",
      targetType: "zone",
      targetId: zoneId,
      targetName: (set.name as string) ?? existing.name,
      detail: JSON.stringify({ geometry: body.points !== undefined || body.radius !== undefined }),
    });
    const zones = await col
      .find(publicZonesQuery(existing.mapId))
      .sort({ createdAt: -1 })
      .toArray();
    return json({ zone: { ...existing, ...set }, zones });
  });
}

// DELETE /api/zones?zoneId=<zoneId> -> the zone's creator or a moderator
export async function DELETE(req: Request) {
  const lim = await rateLimitByIp(req, 20, 60_000, "zones-delete");
  if (!lim.ok) return error("Too many removals. Try again shortly.", 429);
  const { searchParams } = new URL(req.url);
  const zoneId = searchParams.get("zoneId");
  if (!zoneId) return error("Missing zoneId");

  const ctx = await getAdminContext(req);
  if (!ctx.userId) return error("You must be signed in to remove a zone.", 401);
  const userId = ctx.userId;

  return withDb(async (db) => {
    const col = db.collection<Zone>(COLLECTIONS.zones);
    const oid = toObjectId(zoneId);
    const existing = await col.findOne(
      oid ? byIdFilter<Zone>(oid) : ({ _id: zoneId } as unknown as Filter<Zone>)
    );
    if (!existing) return error("Zone not found", 404);

    const moderator = await canModerateMap(ctx, existing.mapId).then((r) => r.ok);
    const creator = !!existing.createdBy && existing.createdBy === userId;
    if (!moderator && !creator) {
      return error("Only the person who drew this zone can remove it.", 403);
    }

    await col.deleteOne(
      oid ? byIdFilter<Zone>(oid) : ({ _id: zoneId } as unknown as Filter<Zone>)
    );
    await logActivity({
      mapId: existing.mapId,
      actorId: userId,
      action: "zone.destroy",
      targetType: "zone",
      targetId: zoneId,
      targetName: existing.name,
    });
    return json({ ok: true, zones: await col.find(publicZonesQuery(existing.mapId)).sort({ createdAt: -1 }).toArray() });
  });
}
