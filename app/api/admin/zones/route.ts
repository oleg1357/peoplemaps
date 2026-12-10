import { NextResponse } from "next/server";
import { COLLECTIONS } from "@/lib/mongodb";
import { withDb, json, error, toObjectId, byIdFilter } from "@/lib/api";
import { getAdminContext, canOnMap } from "@/lib/admin";
import { logActivity } from "@/lib/activity";
import { notifyModeration } from "@/lib/notifications";
import type { Zone, ModerationStatus } from "@/lib/types";

// Admin-only routes for zone management. Access mirrors spots: the map owner,
// global admins, and team members with the matching capability.
//   GET (list)                 -> "read"   (viewers + up)
//   PATCH moderation/hidden    -> "approve" / "moderate"
//   PATCH edit fields          -> "moderate"
//   DELETE                     -> "moderate"

// GET /api/admin/zones?mapId=<mapId>  -> all zones (incl. pending/hidden)
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const mapId = searchParams.get("mapId");
  if (!mapId) return error("Missing mapId");

  const ctx = await getAdminContext(req);
  const perm = await canOnMap(ctx, mapId, "read");
  if (!perm.ok) return error(perm.reason || "Forbidden", 403);

  return withDb(async (db) => {
    const col = db.collection<Zone>(COLLECTIONS.zones);
    const zones = await col.find({ mapId }).sort({ createdAt: -1 }).toArray();
    const pending = zones.filter((z) => z.moderation === "pending").length;
    const hidden = zones.filter((z) => z.hidden === true).length;
    return json({ zones, pending, hidden, total: zones.length });
  });
}

// PATCH /api/admin/zones  -> moderate (approve/reject), hide/restore, or edit
export async function PATCH(req: Request) {
  const {
    zoneId,
    moderation,
    hidden,
    name,
    description,
    value,
    valueCount,
    valueUpdatedAt,
  } = (await req.json()) as {
    zoneId?: string;
    moderation?: ModerationStatus | null;
    hidden?: boolean;
    name?: string;
    description?: string | null;
    value?: number | string | null;
    valueCount?: number | string | null;
    valueUpdatedAt?: string | null;
  };
  if (!zoneId) return error("Missing zoneId");

  const ctx = await getAdminContext(req);

  return withDb(async (db) => {
    const oid = toObjectId(zoneId);
    if (!oid) return error("Invalid zone id");

    const col = db.collection<Zone>(COLLECTIONS.zones);
    const existing = await col.findOne(byIdFilter<Zone>(oid), {
      projection: { mapId: 1, name: 1, createdBy: 1 },
    });
    if (!existing) return error("Zone not found", 404);

    const editsFields =
      hidden !== undefined ||
      name !== undefined ||
      description !== undefined ||
      value !== undefined ||
      valueCount !== undefined ||
      valueUpdatedAt !== undefined;
    const need: "approve" | "moderate" =
      moderation !== undefined && !editsFields ? "approve" : "moderate";
    const perm = await canOnMap(ctx, existing.mapId, need);
    if (!perm.ok) return error(perm.reason || "Forbidden", 403);

    const set: Record<string, unknown> = {};
    if (moderation !== undefined) {
      if (moderation === "approved") {
        set.moderation = "approved";
        set.reviewedBy = ctx.userId;
        set.reviewedAt = new Date().toISOString();
        set.hidden = false;
      } else if (moderation === "rejected") {
        set.moderation = "rejected";
        set.reviewedBy = ctx.userId;
        set.reviewedAt = new Date().toISOString();
      } else {
        set.moderation = "pending";
      }
    }
    if (hidden !== undefined) set.hidden = hidden;
    if (name !== undefined) {
      const trimmed = String(name).trim();
      if (!trimmed || trimmed.length > 60) return error("Zone name must be 1-60 characters.");
      set.name = trimmed;
    }
    if (description !== undefined) {
      set.description = description === null ? null : String(description).slice(0, 300);
    }
    if (Object.keys(set).length > 0) set.updatedAt = new Date().toISOString();
    // Choropleth value + trust count. An entered value stamps its own "as of"
    // time; clearing the value clears the stamp too, so the zone falls back to
    // auto-aggregation from the spots inside it.
    if (value !== undefined) {
      if (value === null) {
        set.value = null;
        set.valueUpdatedAt = null;
      } else {
        const parsed = typeof value === "number" ? value : Number(value);
        if (!Number.isFinite(parsed)) return error("Value must be a number.");
        set.value = parsed;
        set.valueUpdatedAt =
          typeof valueUpdatedAt === "string" && valueUpdatedAt
            ? valueUpdatedAt.slice(0, 40)
            : new Date().toISOString();
      }
    }
    if (valueCount !== undefined) {
      if (valueCount === null) {
        set.valueCount = null;
      } else {
        const parsed = typeof valueCount === "number" ? valueCount : Number(valueCount);
        if (!Number.isInteger(parsed) || parsed < 0) {
          return error("Count must be a whole number of 0 or more.");
        }
        set.valueCount = Math.min(parsed, 1_000_000);
      }
    }
    if (valueUpdatedAt !== undefined && value === undefined) {
      set.valueUpdatedAt =
        valueUpdatedAt === null ? null : String(valueUpdatedAt).slice(0, 40);
    }

    if (Object.keys(set).length === 0) return error("Nothing to update");

    const action = moderation === "approved"
      ? "zone.approve"
      : moderation === "rejected"
        ? "zone.reject"
        : moderation !== undefined
          ? "zone.pending"
          : hidden !== undefined
            ? (hidden ? "zone.hide" : "zone.restore")
            : "zone.edit";
    await logActivity({
      mapId: existing.mapId,
      actorId: ctx.userId,
      action,
      targetType: "zone",
      targetId: zoneId,
      targetName: existing.name,
      detail: JSON.stringify({ moderation, hidden, value, valueCount }),
    });

    await col.updateOne(byIdFilter<Zone>(oid), { $set: set });

    // Let the contributor know their zone was approved or rejected.
    await notifyModeration(
      "zone",
      {
        _id: zoneId,
        mapId: existing.mapId,
        name: existing.name,
        createdBy: existing.createdBy,
      },
      moderation ?? undefined
    );
    return json({ ok: true });
  });
}

// DELETE /api/admin/zones?zoneId=<zoneId>  -> destroy a zone
export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const zoneId = searchParams.get("zoneId");
  if (!zoneId) return error("Missing zoneId");

  const ctx = await getAdminContext(req);

  return withDb(async (db) => {
    const oid = toObjectId(zoneId);
    if (!oid) return error("Invalid zone id");

    const col = db.collection<Zone>(COLLECTIONS.zones);
    const existing = await col.findOne(byIdFilter<Zone>(oid), { projection: { mapId: 1, name: 1 } });
    if (!existing) return error("Zone not found", 404);

    const perm = await canOnMap(ctx, existing.mapId, "moderate");
    if (!perm.ok) return error(perm.reason || "Forbidden", 403);

    await col.deleteOne(byIdFilter<Zone>(oid));
    await logActivity({
      mapId: existing.mapId,
      actorId: ctx.userId,
      action: "zone.destroy",
      targetType: "zone",
      targetId: zoneId,
      targetName: existing.name,
    });
    return NextResponse.json({ ok: true });
  });
}
