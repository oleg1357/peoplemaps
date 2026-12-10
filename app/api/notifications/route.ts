import { COLLECTIONS } from "@/lib/mongodb";
import { withDb, json, error, toObjectId } from "@/lib/api";
import { getAdminContext } from "@/lib/admin";
import type { Filter } from "mongodb";
import type { NotificationEntry } from "@/lib/types";

const DEFAULT_LIMIT = 30;
const MAX_LIMIT = 100;

// GET /api/notifications[?limit=<n>]  -> the signed-in user's notifications
// (newest first) plus how many of their notifications are still unread.
// Every viewer only ever sees their own: the recipient is taken from the
// session, never from the query.
export async function GET(req: Request) {
  const ctx = await getAdminContext(req);
  if (!ctx.userId) {
    return error("You must be signed in to see your notifications.", 401);
  }
  const userId = ctx.userId;

  const { searchParams } = new URL(req.url);
  const raw = Number(searchParams.get("limit"));
  const limit =
    Number.isFinite(raw) && raw > 0 ? Math.min(Math.floor(raw), MAX_LIMIT) : DEFAULT_LIMIT;

  return withDb(async (db) => {
    const col = db.collection<NotificationEntry>(COLLECTIONS.notifications);
    // The badge counts every unread notification, not just the page shown.
    const [notifications, unread] = await Promise.all([
      col.find({ userId }).sort({ createdAt: -1 }).limit(limit).toArray(),
      col.countDocuments({ userId, read: { $ne: true } }),
    ]);
    return json({ notifications, unread });
  });
}

// PATCH /api/notifications  -> mark as read
//   { all: true }        -> every unread notification of the signed-in user
//   { ids: [id, ...] }   -> just those (someone else's ids are ignored)
export async function PATCH(req: Request) {
  const ctx = await getAdminContext(req);
  if (!ctx.userId) {
    return error("You must be signed in to update your notifications.", 401);
  }
  const userId = ctx.userId;

  const body = (await req.json().catch(() => ({}))) as {
    ids?: unknown;
    all?: unknown;
  };

  const filter: Filter<NotificationEntry> = {
    userId,
    read: { $ne: true },
  };
  if (!body.all) {
    const ids = Array.isArray(body.ids) ? body.ids.map((id) => String(id)) : [];
    const oids = ids.map((id) => toObjectId(id)).filter(Boolean);
    if (oids.length === 0) return error("Missing notification ids");
    filter._id = { $in: oids } as unknown as Filter<NotificationEntry>["_id"];
  }

  return withDb(async (db) => {
    const res = await db
      .collection<NotificationEntry>(COLLECTIONS.notifications)
      .updateMany(filter, { $set: { read: true } });
    return json({ ok: true, updated: res.modifiedCount });
  });
}
