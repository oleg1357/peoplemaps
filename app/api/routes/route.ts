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
import { dedupePoints } from "@/lib/geo";
import type { Filter } from "mongodb";
import type { Route } from "@/lib/types";

const MAX_NAME = 100;
const MAX_DESC = 300;
const MAX_VERTICES = 2000;

function publicRoutesQuery(mapId: string): Filter<Route> {
  return publicContentFilter<Route>(mapId);
}

// GET /api/routes?mapId=<mapId>
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const mapId = searchParams.get("mapId");
  if (!mapId) return error("Missing mapId");

  return withDb(async (db) => {
    const routes = await db
      .collection<Route>(COLLECTIONS.routes)
      .find(publicRoutesQuery(mapId))
      .sort({ createdAt: -1 })
      .toArray();
    return json(routes, {
      headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=600" },
    });
  });
}

// POST /api/routes  -> create a route (ordered polyline points)
export async function POST(req: Request) {
  const lim = await rateLimitByIp(req, 10, 60_000, "routes");
  if (!lim.ok) return error("Too many route submissions. Try again shortly.", 429);
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return error("Invalid request body");

  const mapId = typeof body.mapId === "string" ? body.mapId : "";
  if (!mapId) return error("Missing mapId");
  const name = String(body.name ?? "").trim();
  if (!name || name.length > MAX_NAME) return error(`Route requires a name (max ${MAX_NAME} chars).`);
  const description =
    typeof body.description === "string"
      ? body.description.slice(0, MAX_DESC)
      : null;
  const color =
    typeof body.color === "string" && hasValidColor(body.color)
      ? body.color
      : null;

  if (!Array.isArray(body.points) || body.points.length < 2) {
    return error("Routes require at least 2 points.");
  }
  if (body.points.length > MAX_VERTICES) {
    return error(`Too many points (max ${MAX_VERTICES}).`);
  }
  const points = routePoints(body.points);
  if (!points) return error("Invalid route path.");

  const ctx = await getAdminContext(req);
  const userId = ctx.userId;
  const map = await getMap(mapId);

  const contrib = await canContribute(ctx, map);
  if (!contrib.ok) return error(contrib.reason || "Forbidden", 403);

  const draw = await canDraw(ctx, map);
  if (!draw.ok) return error(draw.reason || "Forbidden", 403);

  let moderation: Route["moderation"] = "pending";
  if (await canModerateMap(ctx, mapId).then((r) => r.ok)) {
    moderation = "approved";
  } else if (map && map.requireApproval === false) {
    moderation = "approved";
  }

  if (moderation === "pending") {
    const auto = await applyAutoModeration(mapId, { name, description });
    if (auto) moderation = auto;
  }

  const route: Route = {
    mapId,
    name,
    points,
    color,
    description,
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
    const col = db.collection<Route>(COLLECTIONS.routes);
    const result = await col.insertOne(route);
    await logActivity({
      mapId,
      actorId: ctx.userId,
      action: "route.create",
      targetType: "route",
      targetId: result.insertedId.toString(),
      targetName: route.name,
    });
    const routes = await col
      .find(publicRoutesQuery(mapId))
      .sort({ createdAt: -1 })
      .toArray();
    return json({ route: { ...route, _id: result.insertedId }, routes }, { status: 201 });
  });
}


// Validate a route path: enough points, real coordinates.
function routePoints(raw: unknown): [number, number][] | null {
  if (!Array.isArray(raw) || raw.length < 2 || raw.length > MAX_VERTICES) return null;
  for (const p of raw) {
    if (!isValidLatLng(p)) return null;
  }
  const points = dedupePoints(raw as [number, number][]);
  return points.length >= 2 ? points : null;
}

// PATCH /api/routes -> edit a route the viewer drew (or as a moderator):
// its name/description/colour, or its path.
export async function PATCH(req: Request) {
  const lim = await rateLimitByIp(req, 20, 60_000, "routes-edit");
  if (!lim.ok) return error("Too many edits. Try again shortly.", 429);
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return error("Invalid request body");
  const routeId = typeof body.routeId === "string" ? body.routeId : "";
  if (!routeId) return error("Missing routeId");

  const ctx = await getAdminContext(req);
  if (!ctx.userId) return error("You must be signed in to edit a route.", 401);
  const userId = ctx.userId;

  return withDb(async (db) => {
    const col = db.collection<Route>(COLLECTIONS.routes);
    const oid = toObjectId(routeId);
    const existing = await col.findOne(
      oid ? byIdFilter<Route>(oid) : ({ _id: routeId } as unknown as Filter<Route>)
    );
    if (!existing) return error("Route not found", 404);

    const moderator = await canModerateMap(ctx, existing.mapId).then((r) => r.ok);
    const creator = !!existing.createdBy && existing.createdBy === userId;
    if (!moderator && !creator) {
      return error("Only the person who drew this route can edit it.", 403);
    }
    if (await isBannedOnMap(db, existing.mapId, userId)) {
      return error("You are banned from contributing to this map.", 403);
    }

    const set: Record<string, unknown> = {};
    if (body.name !== undefined) {
      const name = String(body.name).trim();
      if (!name || name.length > MAX_NAME) {
        return error(`Route name must be 1-${MAX_NAME} characters.`);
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
    if (body.points !== undefined) {
      const points = routePoints(body.points);
      if (!points) return error("Invalid route path.");
      set.points = points;
    }

    if (Object.keys(set).length === 0) return error("Nothing to update");
    set.updatedAt = new Date().toISOString();

    await col.updateOne(
      oid ? byIdFilter<Route>(oid) : ({ _id: routeId } as unknown as Filter<Route>),
      { $set: set }
    );
    await logActivity({
      mapId: existing.mapId,
      actorId: userId,
      action: "route.edit",
      targetType: "route",
      targetId: routeId,
      targetName: (set.name as string) ?? existing.name,
      detail: JSON.stringify({ geometry: body.points !== undefined }),
    });
    const routes = await col
      .find(publicRoutesQuery(existing.mapId))
      .sort({ createdAt: -1 })
      .toArray();
    return json({ route: { ...existing, ...set }, routes });
  });
}

// DELETE /api/routes?routeId=<routeId> -> the route's creator or a moderator
export async function DELETE(req: Request) {
  const lim = await rateLimitByIp(req, 20, 60_000, "routes-delete");
  if (!lim.ok) return error("Too many removals. Try again shortly.", 429);
  const { searchParams } = new URL(req.url);
  const routeId = searchParams.get("routeId");
  if (!routeId) return error("Missing routeId");

  const ctx = await getAdminContext(req);
  if (!ctx.userId) return error("You must be signed in to remove a route.", 401);
  const userId = ctx.userId;

  return withDb(async (db) => {
    const col = db.collection<Route>(COLLECTIONS.routes);
    const oid = toObjectId(routeId);
    const existing = await col.findOne(
      oid ? byIdFilter<Route>(oid) : ({ _id: routeId } as unknown as Filter<Route>)
    );
    if (!existing) return error("Route not found", 404);

    const moderator = await canModerateMap(ctx, existing.mapId).then((r) => r.ok);
    const creator = !!existing.createdBy && existing.createdBy === userId;
    if (!moderator && !creator) {
      return error("Only the person who drew this route can remove it.", 403);
    }

    await col.deleteOne(
      oid ? byIdFilter<Route>(oid) : ({ _id: routeId } as unknown as Filter<Route>)
    );
    await logActivity({
      mapId: existing.mapId,
      actorId: userId,
      action: "route.destroy",
      targetType: "route",
      targetId: routeId,
      targetName: existing.name,
    });
    return json({
      ok: true,
      routes: await col
        .find(publicRoutesQuery(existing.mapId))
        .sort({ createdAt: -1 })
        .toArray(),
    });
  });
}
