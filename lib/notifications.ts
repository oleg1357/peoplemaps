import { COLLECTIONS, getDb } from "@/lib/mongodb";
import type { NotificationEntry, ModerationStatus } from "@/lib/types";

// Contributor notifications, written by the moderation and comment routes and
// read by their recipient only (GET /api/notifications). Demo mode mirrors this
// in lib/demo-store.ts, so the bell behaves the same without a backend.

// Best-effort write; never throws so a notification can't take a moderation or
// comment route down with it.
export async function sendNotification(
  entry: Omit<NotificationEntry, "_id" | "createdAt" | "read">
): Promise<void> {
  if (!entry.userId) return; // e.g. seeded content without an owner
  try {
    const db = await getDb();
    if (!db) return;
    await db.collection<NotificationEntry>(COLLECTIONS.notifications).insertOne({
      ...entry,
      read: false,
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("Failed to write notification:", err instanceof Error ? err.message : err);
  }
}

const NOUN = { spot: "spot", zone: "zone", route: "route" } as const;

// A spot of a map is announced in the same place it lives on: /map with the map
// (and spot) selected, which registers private maps too.
function mapHref(mapId: string, spotId?: string | null): string {
  const params = new URLSearchParams({ map: mapId });
  if (spotId) params.set("spot", spotId);
  return `/map?${params.toString()}`;
}

// Tell a contributor their content was approved or rejected. The author is told
// even when they are the moderator: the alert confirms the item went live.
export async function notifyModeration(
  targetType: "spot" | "zone" | "route",
  target: { _id?: string; mapId: string; name: string; createdBy?: string | null },
  moderation: ModerationStatus | undefined
): Promise<void> {
  if (!target._id || !target.createdBy) return;
  if (moderation !== "approved" && moderation !== "rejected") return;
  await sendNotification({
    userId: target.createdBy,
    mapId: target.mapId,
    kind: `${targetType}.${moderation}`,
    targetType,
    targetId: target._id,
    targetName: target.name,
    message: `Your ${NOUN[targetType]} “${target.name}” was ${moderation}.`,
    href: mapHref(target.mapId, targetType === "spot" ? target._id : null),
  });
}

// Tell a review's author that someone commented on it. Replying to your own
// review is not news, so that case is skipped.
export async function notifyReviewReply(input: {
  review: { _id?: string; user_fk?: string | null };
  spot: { _id?: string; mapId: string; name: string };
  replierId: string | null;
  replierName?: string | null;
}): Promise<void> {
  const author = input.review.user_fk;
  if (!input.review._id || !input.spot._id || !author) return;
  if (author === input.replierId) return;
  const who = input.replierName?.trim() || "Someone";
  await sendNotification({
    userId: author,
    mapId: input.spot.mapId,
    kind: "review.reply",
    targetType: "review",
    targetId: input.review._id,
    targetName: input.spot.name,
    message: `${who} replied to your review of “${input.spot.name}”.`,
    href: mapHref(input.spot.mapId, input.spot._id),
  });
}
