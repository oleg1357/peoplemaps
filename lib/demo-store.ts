// localStorage-backed demo store. Mirrors the API surface in lib/api-client.ts
// so components behave identically when no backend (MongoDB + Sanity + Supabase)
// is configured. Every function is async to match the network path, and data is
// seeded from lib/demo-data.ts on first use, then persisted to localStorage.

import {
  DEMO_ADMIN_USER_ID,
  DEMO_MAP_ROLES,
  DEMO_MAPS,
  DEMO_SPOTS,
  DEMO_REVIEWS,
  DEMO_COMMENTS,
  DEMO_PHOTOS,
  DEMO_ZONES,
  DEMO_ROUTES,
  DEMO_NOTIFICATIONS,
} from "./demo-data";
import { getUser } from "./auth-store";
import { SEED_ACCOUNTS } from "./auth-data";
import { ROLE_CAPABILITIES, type MapCapability } from "./roles";
import type {
  Spot,
  Zone,
  Route,
  Review,
  ReviewComment,
  SpotPhoto,
  SpotStatus,
  SpotReport,
  ProfileData,
  MapDocument,
  MapBan,
  NotificationEntry,
  ModerationStatus,
} from "./types";
import type {
  AdminMapsResponse,
  MapData,
  MapDataOptions,
  MapRoleEntry,
} from "./api-client";

const LS = {
  spots: "peoplemaps_demo_spots",
  reviews: "peoplemaps_demo_reviews",
  comments: "peoplemaps_demo_comments",
  photos: "peoplemaps_demo_photos",
  zones: "peoplemaps_demo_zones",
  routes: "peoplemaps_demo_routes",
  votes: "peoplemaps_demo_votes",
  reports: "peoplemaps_demo_reports",
  bans: "peoplemaps_demo_bans",
  activity: "peoplemaps_demo_activity",
  notifications: "peoplemaps_demo_notifications",
  roles: "peoplemaps_demo_roles",
} as const;

function readCollection<T>(key: string, seed: T[]): T[] {
  if (typeof window === "undefined") return seed;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return seed;
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as T[]) : seed;
  } catch {
    return seed;
  }
}

function writeCollection<T>(key: string, value: T[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage full / blocked — the in-memory result still works this session
  }
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

// Demo user id is stored by lib/auth-store under the same key (`"1"`).
function currentUserId(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem("peoplemaps_user_id");
}

// Audit trail for the demo admin's Activity tab: the same entries the API
// routes log, kept in localStorage.
export interface DemoActivity {
  _id: string;
  mapId: string;
  actorId: string | null;
  action: string;
  targetType: "spot" | "zone" | "route" | "map";
  targetId?: string | null;
  targetName?: string | null;
  detail?: string | null;
  createdAt: string;
}

function logDemoActivity(
  entry: Omit<DemoActivity, "_id" | "createdAt" | "actorId">
): void {
  const list = readCollection<DemoActivity>(LS.activity, []);
  writeCollection(LS.activity, [
    {
      ...entry,
      _id: uid("activity"),
      actorId: currentUserId(),
      createdAt: new Date().toISOString(),
    },
    ...list,
  ].slice(0, 500));
}

// Notifications for a contributor, mirroring lib/notifications.ts (the alerts
// the moderation and comment routes write) in localStorage.
function pushDemoNotification(
  entry: Omit<NotificationEntry, "_id" | "createdAt" | "read">
): void {
  if (!entry.userId) return;
  saveNotifications(
    [
      {
        ...entry,
        _id: uid("notification"),
        read: false,
        createdAt: new Date().toISOString(),
      },
      ...notifications(),
    ].slice(0, 200)
  );
}

const NOTIFICATION_NOUN = { spot: "spot", zone: "zone", route: "route" } as const;

// Same message and deep link as the server's notifyModeration(). Content you
// moderate yourself is skipped: your own action needs no alert.
function notifyDemoModeration(
  targetType: "spot" | "zone" | "route",
  target: { _id?: string; mapId: string; name: string; createdBy?: string | null },
  moderation: ModerationStatus | undefined
): void {
  if (!target._id || !target.createdBy || target.createdBy === currentUserId()) return;
  if (moderation !== "approved" && moderation !== "rejected") return;
  const params = new URLSearchParams({ map: target.mapId });
  if (targetType === "spot") params.set("spot", target._id);
  pushDemoNotification({
    userId: target.createdBy,
    mapId: target.mapId,
    kind: `${targetType}.${moderation}`,
    targetType,
    targetId: target._id,
    targetName: target.name,
    message: `Your ${NOTIFICATION_NOUN[targetType]} “${target.name}” was ${moderation}.`,
    href: `/map?${params.toString()}`,
  });
}

function spots(): Spot[] {
  return readCollection<Spot>(LS.spots, DEMO_SPOTS);
}
function reviews(): Review[] {
  return readCollection<Review>(LS.reviews, DEMO_REVIEWS);
}
function comments(): ReviewComment[] {
  return readCollection<ReviewComment>(LS.comments, DEMO_COMMENTS);
}
function photos(): SpotPhoto[] {
  return readCollection<SpotPhoto>(LS.photos, DEMO_PHOTOS);
}
function zones(): Zone[] {
  return readCollection<Zone>(LS.zones, DEMO_ZONES);
}
function routes(): Route[] {
  return readCollection<Route>(LS.routes, DEMO_ROUTES);
}
function votes(): { reviewId: string; userId: string }[] {
  return readCollection(LS.votes, []);
}
function notifications(): NotificationEntry[] {
  return readCollection<NotificationEntry>(LS.notifications, DEMO_NOTIFICATIONS);
}

const saveSpots = (v: Spot[]) => writeCollection(LS.spots, v);
const saveReviews = (v: Review[]) => writeCollection(LS.reviews, v);
const saveComments = (v: ReviewComment[]) => writeCollection(LS.comments, v);
const savePhotos = (v: SpotPhoto[]) => writeCollection(LS.photos, v);
const saveZones = (v: Zone[]) => writeCollection(LS.zones, v);
const saveRoutes = (v: Route[]) => writeCollection(LS.routes, v);
const saveVotes = (v: { reviewId: string; userId: string }[]) => writeCollection(LS.votes, v);
const saveReports = (v: SpotReport[]) => writeCollection(LS.reports, v);
const saveNotifications = (v: NotificationEntry[]) =>
  writeCollection(LS.notifications, v);

function isPublic<T extends { moderation?: string; hidden?: boolean }>(doc: T): boolean {
  return (doc.moderation === "approved" || !doc.moderation) && doc.hidden !== true;
}

function helpfulCountFor(reviewId: string): number {
  return votes().filter((v) => v.reviewId === reviewId).length;
}

function votedBy(reviewId: string, userId: string | null): boolean {
  return Boolean(userId && votes().some((v) => v.reviewId === reviewId && v.userId === userId));
}

// ---- Map data (single batched request, mirrors GET /api/map-data) ----

const DEFAULT_SPOT_LIMIT = 2000;
const MAX_SPOT_LIMIT = 5000;

// Same windowing as GET /api/map-data: `bbox` keeps the spots inside the
// visible bounds and `limit` caps them, with the total in the payload.
function inBbox(
  spot: Spot,
  bbox: MapDataOptions["bbox"]
): boolean {
  if (!bbox) return true;
  const [south, west, north, east] = bbox;
  return spot.lat >= south && spot.lat <= north && spot.lng >= west && spot.lng <= east;
}

function publicSpotsInWindow(mapId: string, opts: MapDataOptions): Spot[] {
  return spots()
    .filter((s) => s.mapId === mapId && isPublic(s) && inBbox(s, opts.bbox))
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    .map((s) => ({ ...s, _id: s._id! }));
}

export async function demoFetchSpotsInView(
  mapId: string,
  bbox: [number, number, number, number],
  limit = 1000
): Promise<{ spots: Spot[]; total: number; truncated: boolean }> {
  const all = publicSpotsInWindow(mapId, { bbox });
  const list = all.slice(0, Math.min(limit, MAX_SPOT_LIMIT));
  return { spots: list, total: all.length, truncated: list.length < all.length };
}

export async function demoFetchMapData(
  mapId: string,
  opts: MapDataOptions = {}
): Promise<MapData> {
  const userId = currentUserId();
  const limit = Math.min(opts.limit ?? DEFAULT_SPOT_LIMIT, MAX_SPOT_LIMIT);
  const matching = publicSpotsInWindow(mapId, opts);
  const spotsTotal = matching.length;
  const mapSpots = matching.slice(0, limit);

  const mapZones = zones()
    .filter((z) => z.mapId === mapId && isPublic(z))
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  const mapRoutes = routes()
    .filter((r) => r.mapId === mapId && isPublic(r))
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));

  const spotIds = mapSpots.map((s) => s._id);
  const reviewCol = reviews();
  const mapReviews = reviewCol
    .filter((r) => r._id && spotIds.includes(r.spotId))
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .map((r) => ({
      ...r,
      helpfulCount: helpfulCountFor(r._id!),
      voted: votedBy(r._id!, userId),
    }));

  const reviewIds = mapReviews.map((r) => r._id!);
  const mapComments = comments()
    .filter((c) => c.reviewId && reviewIds.includes(c.reviewId))
    .sort((a, b) => (a.date < b.date ? 1 : -1));

  // Demo-mode payloads keep the photo bytes so detail panels render immediately
  // (the live backend ships metadata only and fetches bytes lazily).
  const mapPhotos = photos().filter((p) => spotIds.includes(p.spotId));

  return {
    spots: mapSpots,
    reviews: mapReviews,
    comments: mapComments,
    photos: mapPhotos,
    zones: mapZones,
    routes: mapRoutes,
    spotsTotal,
    spotsTruncated: mapSpots.length < spotsTotal,
  };
}

// ---- Spots ----

export async function demoFetchMapSpots(mapId: string): Promise<Spot[]> {
  const data = await demoFetchMapData(mapId);
  return data.spots;
}

export async function demoFetchSpotById(spotId: string): Promise<Spot | null> {
  return spots().find((s) => s._id === spotId) ?? null;
}

export async function demoCreateSpot(
  input: Omit<Spot, "_id" | "createdAt">
): Promise<{ spot: Spot; spots: Spot[] }> {
  const spot: Spot = {
    ...input,
    _id: uid("spot"),
    createdAt: new Date().toISOString(),
    moderation: "approved",
    hidden: false,
  };
  saveSpots([spot, ...spots()]);
  logDemoActivity({
    mapId: input.mapId,
    action: "spot.create",
    targetType: "spot",
    targetId: spot._id,
    targetName: spot.name,
  });
  const data = await demoFetchMapData(input.mapId);
  return { spot, spots: data.spots };
}

export async function demoUpdateOwnSpot(
  spotId: string,
  fields: {
    name?: string;
    street?: string;
    city?: string;
    zip?: number;
    lat?: number;
    lng?: number;
    marker?: string | null;
    markerColor?: string | null;
    priceLevel?: number | null;
    hoursNote?: string | null;
    tags?: string[] | null;
    tip?: string | null;
  }
): Promise<Spot | null> {
  const all = spots();
  const idx = all.findIndex((s) => s._id === spotId);
  if (idx === -1) return null;
  const updated: Spot = { ...all[idx], ...fields };
  const next = [...all];
  next[idx] = updated;
  saveSpots(next);
  return updated;
}

export async function demoDeleteSpot(spotId: string): Promise<void> {
  const target = spots().find((x) => x._id === spotId);
  if (target) {
    logDemoActivity({
      mapId: target.mapId,
      action: "spot.destroy",
      targetType: "spot",
      targetId: spotId,
      targetName: target.name,
    });
  }
  const revs = reviews().filter((r) => r.spotId === spotId);
  const revIds = revs.map((r) => r._id!).filter(Boolean);
  saveSpots(spots().filter((s) => s._id !== spotId));
  saveReviews(reviews().filter((r) => r.spotId !== spotId));
  saveComments(comments().filter((c) => !revIds.includes(c.reviewId || "")));
  savePhotos(photos().filter((p) => p.spotId !== spotId));
  saveVotes(votes().filter((v) => !revIds.includes(v.reviewId)));
}

// ---- Zones & routes ----

export async function demoCreateZone(
  input: Omit<Zone, "_id" | "createdAt">
): Promise<{ zone: Zone; zones: Zone[] }> {
  const zone: Zone = {
    ...input,
    _id: uid("zone"),
    // The demo user owns what they draw, so they can edit or remove it later.
    createdBy: input.createdBy ?? currentUserId(),
    createdAt: new Date().toISOString(),
    moderation: input.moderation ?? "approved",
    hidden: false,
  };
  saveZones([zone, ...zones()]);
  logDemoActivity({
    mapId: input.mapId,
    action: "zone.create",
    targetType: "zone",
    targetId: zone._id,
    targetName: zone.name,
  });
  const data = await demoFetchMapData(input.mapId);
  return { zone, zones: data.zones };
}

export async function demoCreateRoute(
  input: Omit<Route, "_id" | "createdAt">
): Promise<{ route: Route; routes: Route[] }> {
  const route: Route = {
    ...input,
    _id: uid("route"),
    createdBy: input.createdBy ?? currentUserId(),
    createdAt: new Date().toISOString(),
    moderation: input.moderation ?? "approved",
    hidden: false,
  };
  saveRoutes([route, ...routes()]);
  logDemoActivity({
    mapId: input.mapId,
    action: "route.create",
    targetType: "route",
    targetId: route._id,
    targetName: route.name,
  });
  const data = await demoFetchMapData(input.mapId);
  return { route, routes: data.routes };
}

// Edit a zone/route the demo user drew: fields, geometry, or a redraw.
export async function demoUpdateZone(
  zoneId: string,
  patch: Partial<Omit<Zone, "_id" | "mapId" | "createdAt">>
): Promise<{ zone: Zone; zones: Zone[] } | null> {
  const all = zones();
  const existing = all.find((z) => z._id === zoneId);
  if (!existing) return null;
  const zone: Zone = { ...existing, ...patch };
  saveZones(all.map((z) => (z._id === zoneId ? zone : z)));
  const data = await demoFetchMapData(zone.mapId);
  return { zone, zones: data.zones };
}

export async function demoDeleteZone(zoneId: string): Promise<Zone[]> {
  const all = zones();
  const existing = all.find((z) => z._id === zoneId);
  saveZones(all.filter((z) => z._id !== zoneId));
  if (!existing) return [];
  const data = await demoFetchMapData(existing.mapId);
  return data.zones;
}

export async function demoUpdateRoute(
  routeId: string,
  patch: Partial<Omit<Route, "_id" | "mapId" | "createdAt">>
): Promise<{ route: Route; routes: Route[] } | null> {
  const all = routes();
  const existing = all.find((r) => r._id === routeId);
  if (!existing) return null;
  const route: Route = { ...existing, ...patch };
  saveRoutes(all.map((r) => (r._id === routeId ? route : r)));
  const data = await demoFetchMapData(route.mapId);
  return { route, routes: data.routes };
}

export async function demoDeleteRoute(routeId: string): Promise<Route[]> {
  const all = routes();
  const existing = all.find((r) => r._id === routeId);
  saveRoutes(all.filter((r) => r._id !== routeId));
  if (!existing) return [];
  const data = await demoFetchMapData(existing.mapId);
  return data.routes;
}

// ---- Reviews ----

export async function demoFetchReviews(spotId: string): Promise<Review[]> {
  const userId = currentUserId();
  return reviews()
    .filter((r) => r.spotId === spotId)
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .map((r) => ({
      ...r,
      helpfulCount: helpfulCountFor(r._id!),
      voted: votedBy(r._id!, userId),
    }));
}

export async function demoAddReview(
  spotId: string,
  score: number,
  review: string,
  userId?: string | null
): Promise<Review | null> {
  if (!(userId ?? currentUserId())) {
    throw new Error("You must be signed in to review this spot.");
  }
  const spot = spots().find((s) => s._id === spotId);
  if (!spot) return null;
  const doc: Review = {
    _id: uid("review"),
    spotId,
    review,
    score: Math.max(0, Math.min(5, Math.round(Number(score) || 0))),
    date: new Date().toISOString().slice(0, 10),
    user_fk: userId ?? currentUserId(),
    helpfulCount: 0,
    voted: false,
  };
  saveReviews([doc, ...reviews()]);
  return doc;
}

export async function demoUpdateReview(
  reviewId: string,
  review: string,
  score: number
): Promise<void> {
  saveReviews(
    reviews().map((r) =>
      r._id === reviewId
        ? { ...r, review, score: Math.max(0, Math.min(5, Math.round(Number(score) || 0))) }
        : r
    )
  );
}

export async function demoDeleteReview(reviewId: string): Promise<void> {
  saveReviews(reviews().filter((r) => r._id !== reviewId));
  saveComments(comments().filter((c) => c.reviewId !== reviewId));
  saveVotes(votes().filter((v) => v.reviewId !== reviewId));
}

// ---- Comments ----

export async function demoFetchComments(reviewId: string): Promise<ReviewComment[]> {
  return comments()
    .filter((c) => c.reviewId === reviewId)
    .sort((a, b) => (a.date < b.date ? 1 : -1));
}

export async function demoAddComment(
  reviewId: string,
  text: string,
  opts: { userId?: string | null; parentId?: string | null; authorName?: string } = {}
): Promise<ReviewComment | null> {
  if (!(opts.userId ?? currentUserId())) {
    throw new Error("You must be signed in to comment.");
  }
  const doc: ReviewComment = {
    _id: uid("comment"),
    reviewId,
    text,
    date: new Date().toISOString().slice(0, 10),
    user_fk: opts.userId ?? currentUserId(),
    authorName: opts.authorName,
    parentId: opts.parentId ?? null,
  };
  if (doc.parentId) {
    const parent = comments().find((c) => c._id === doc.parentId && c.reviewId === reviewId);
    if (!parent) return null;
  }
  saveComments([...comments(), doc]);
  // Same alert as the comment route: the review's author hears about it (unless
  // they are the one replying).
  const review = reviews().find((r) => r._id === reviewId);
  const spot = review?.spotId
    ? spots().find((s) => s._id === review.spotId)
    : undefined;
  const author = review?.user_fk;
  if (review && spot && author && author !== doc.user_fk) {
    pushDemoNotification({
      userId: author,
      mapId: spot.mapId,
      kind: "review.reply",
      targetType: "review",
      targetId: reviewId,
      targetName: spot.name,
      message: `${doc.authorName?.trim() || "Someone"} replied to your review of “${spot.name}”.`,
      href: `/map?map=${encodeURIComponent(spot.mapId)}&spot=${encodeURIComponent(spot._id ?? "")}`,
    });
  }
  return doc;
}

export async function demoDeleteComment(commentId: string): Promise<void> {
  const col = comments();
  const ids = new Set<string>([commentId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const c of col) {
      if (c.parentId && ids.has(c.parentId) && c._id && !ids.has(c._id)) {
        ids.add(c._id);
        changed = true;
      }
    }
  }
  saveComments(col.filter((c) => !(c._id && ids.has(c._id))));
}

// ---- Status ----

export async function demoFetchStatus(spotId: string): Promise<SpotStatus> {
  return spots().find((s) => s._id === spotId)?.status ?? "unknown";
}

export async function demoSetStatus(spotId: string, status: SpotStatus): Promise<void> {
  if (!currentUserId()) {
    throw new Error("You must be signed in to update a spot's status.");
  }
  saveSpots(spots().map((s) => (s._id === spotId ? { ...s, status } : s)));
}

// ---- Votes ----

export async function demoToggleHelpfulReview(
  reviewId: string,
  userId: string | null
): Promise<{ count: number; voted: boolean }> {
  if (!userId) {
    return { count: helpfulCountFor(reviewId), voted: false };
  }
  const col = votes();
  const existing = col.find((v) => v.reviewId === reviewId && v.userId === userId);
  const next = existing
    ? col.filter((v) => v !== existing)
    : [...col, { reviewId, userId }];
  saveVotes(next);
  return { count: next.filter((v) => v.reviewId === reviewId).length, voted: !existing };
}

// ---- Photos ----

export async function demoFetchPhotos(spotId: string): Promise<SpotPhoto[]> {
  return photos()
    .filter((p) => p.spotId === spotId)
    .sort((a, b) => (a.date < b.date ? 1 : -1));
}

export async function demoAddSpotPhoto(
  spotId: string,
  dataUrl: string,
  userId?: string | null
): Promise<SpotPhoto | null> {
  const all = photos();
  const existing = all.filter((p) => p.spotId === spotId);
  const spot = spots().find((s) => s._id === spotId);
  const map = DEMO_MAPS.find((m) => m._id === spot?.mapId);
  const max = map?.maxPhotosPerSpot ?? 6;
  const doc: SpotPhoto = {
    _id: uid("photo"),
    spotId,
    dataUrl,
    date: new Date().toISOString().slice(0, 10),
    uploader_fk: userId ?? currentUserId(),
  };
  let next = [doc, ...existing];
  if (max > 0 && next.length > max) {
    next = next.slice(0, max);
  }
  savePhotos(next);
  return doc;
}

// ---- Reports ----

export async function demoReportSpot(
  spotId: string,
  reason: string
): Promise<{ ok: boolean; alreadyReported: boolean }> {
  const reports = readCollection<SpotReport>(LS.reports, []);
  const s = spots().find((x) => x._id === spotId);
  const reporterId = currentUserId() ?? "guest";
  const existing = reports.find(
    (r) => r.spotId === spotId && r.reporterId === reporterId && r.status === "open"
  );
  if (existing) return { ok: false, alreadyReported: true };
  saveReports([
    ...reports,
    {
      _id: uid("report"),
      spotId,
      mapId: s?.mapId ?? "",
      reporterId,
      reason,
      spotName: s?.name,
      status: "open",
      createdAt: new Date().toISOString(),
    },
  ]);
  return { ok: true, alreadyReported: false };
}

// ---- Profile / "my contributions" (demo mirror of GET /api/me) ----
// Everything is derived from the seeded collections for the signed-in demo user,
// so the dashboard shows the same stats and lists as the backend path.

export async function demoFetchProfile(): Promise<ProfileData> {
  const userId = currentUserId();
  const account = getUser(userId);
  const user = {
    id: userId ?? "",
    email: account?.email ?? null,
    firstName: account?.firstName ?? "",
    lastName: account?.lastName ?? "",
    displayName: account
      ? `${account.firstName} ${account.lastName}`.trim()
      : "",
    initials: (
      account?.firstName?.slice(0, 1) ||
      account?.email?.slice(0, 1) ||
      "?"
    ).toUpperCase(),
    memberSince: null,
  };
  const empty: ProfileData = {
    user,
    stats: {
      spots: 0,
      reviews: 0,
      comments: 0,
      photos: 0,
      votes: 0,
      helpfulReceived: 0,
      mapsOwned: 0,
    },
    maps: [],
    contributions: { spots: [], reviews: [], comments: [], photos: [] },
  };
  if (!userId) return empty;

  const allSpots = spots();
  const allReviews = reviews();
  const allComments = comments();
  const allPhotos = photos();
  const byId = new Map(allSpots.map((s) => [s._id ?? "", s]));
  const mapById = (id: string) => DEMO_MAPS.find((m) => m._id === id) ?? null;

  const mySpots = allSpots.filter((s) => s.createdBy === userId && !s.hidden);
  const myReviews = allReviews.filter((r) => r.user_fk === userId);
  const myComments = allComments.filter((c) => c.user_fk === userId);
  const myPhotos = allPhotos.filter((p) => p.uploader_fk === userId);
  const myMaps = DEMO_MAPS.filter((m) => m.ownerId === userId);

  const spotName = (spotId: string) => byId.get(spotId)?.name ?? "Removed spot";
  const spotMap = (spotId: string) => {
    const spot = byId.get(spotId);
    return spot ? mapById(spot.mapId) : null;
  };

  return {
    user,
    stats: {
      spots: mySpots.length,
      reviews: myReviews.length,
      comments: myComments.length,
      photos: myPhotos.length,
      votes: votes().filter((v) => v.userId === userId).length,
      helpfulReceived: myReviews.reduce(
        (sum, r) => sum + helpfulCountFor(r._id ?? ""),
        0
      ),
      mapsOwned: myMaps.length,
    },
    maps: myMaps.map((m) => ({
      _id: m._id,
      title: m.title,
      slug: m.slug ?? null,
      description: m.description ?? "",
      accentColor: m.accentColor ?? null,
      spotCount: allSpots.filter((s) => s.mapId === m._id && isPublic(s)).length,
      coverUrl: null,
    })),
    contributions: {
      spots: mySpots.map((s) => ({
        _id: s._id!,
        mapId: s.mapId,
        mapTitle: mapById(s.mapId)?.title ?? "Map",
        mapSlug: mapById(s.mapId)?.slug ?? null,
        name: s.name,
        city: s.city,
        status: s.status,
        moderation: s.moderation,
        marker: s.marker ?? null,
        markerColor: s.markerColor ?? null,
        createdAt: s.createdAt,
      })),
      reviews: myReviews.map((r) => ({
        _id: r._id!,
        spotId: r.spotId,
        spotName: spotName(r.spotId),
        mapId: byId.get(r.spotId)?.mapId ?? "",
        mapTitle: spotMap(r.spotId)?.title ?? "Map",
        mapSlug: spotMap(r.spotId)?.slug ?? null,
        score: r.score,
        review: r.review,
        date: r.date,
      })),
      comments: myComments.map((c) => {
        const review = allReviews.find((r) => r._id === c.reviewId);
        return {
          _id: c._id!,
          spotId: review?.spotId ?? "",
          spotName: review ? spotName(review.spotId) : "Removed spot",
          reviewText: review?.review ?? "",
          text: c.text,
          date: c.date,
        };
      }),
      photos: myPhotos.map((p) => ({
        _id: p._id!,
        spotId: p.spotId,
        spotName: spotName(p.spotId),
        mapId: byId.get(p.spotId)?.mapId ?? "",
        mapSlug: spotMap(p.spotId)?.slug ?? null,
        dataUrl: p.url ?? p.dataUrl ?? "",
        date: p.date,
      })),
    },
  };
}


// ---- Admin (demo): listings, moderation, hides, reports & bans ----
// The admin panel works without a backend by reading and writing the same
// localStorage collections the map uses. Map documents live in DEMO_MAPS, so the
// per-map settings edits apply for the session only.

export async function demoFetchAdminMaps(): Promise<AdminMapsResponse> {
  const userId = currentUserId();
  // The demo's people have seeded standings: the owner of a map is its
  // `ownerId`, the admin runs every map, and a team member holds their role
  // here (lib/demo-data.ts seeds it, the Moderators tab edits it), so the admin
  // views gate the same way as the API.
  const isAdmin = userId === DEMO_ADMIN_USER_ID;
  const team = teamRows();
  const entries = DEMO_MAPS.map((m) => {
    const list = spots().filter((s) => s.mapId === m._id);
    const member = userId
      ? team.find((t) => t.mapId === m._id && t.userId === userId)
      : undefined;
    const role: "owner" | "moderator" | "reviewer" | "viewer" | undefined =
      m.ownerId && m.ownerId === userId ? "owner" : member?.role;
    const caps =
      role && role !== "owner" && !isAdmin
        ? (member?.capabilities ?? [...ROLE_CAPABILITIES[role]])
        : undefined;
    return {
      ...m,
      spotTotal: list.length,
      spotPending: list.filter((s) => s.moderation === "pending").length,
      spotHidden: list.filter((s) => s.hidden === true).length,
      ...(role ? { role } : {}),
      ...(caps ? { caps } : {}),
    };
  });
  // A team member sees the maps they hold a role on; the admin sees them all.
  const visible = isAdmin ? entries : entries.filter((m) => m.role);
  return {
    maps: visible,
    owned: visible.filter((m) => m.role === "owner"),
    isAdmin,
  };
}

// ---- Map team roles (demo) ----
// The seeded roles (lib/demo-data.ts) are every demo map's starting team; the
// invites, role changes and removals below persist in localStorage, mirroring
// the owner-only /api/admin/maps/roles route.
interface DemoTeamRow {
  _id: string;
  mapId: string;
  userId: string;
  role: "viewer" | "reviewer" | "moderator";
  capabilities?: MapRoleEntry["capabilities"];
  displayName: string;
  email?: string;
  addedBy: string;
  addedAt: string;
}

const DEMO_TEAM_SEED: DemoTeamRow[] = Object.entries(DEMO_MAP_ROLES).flatMap(
  ([mapId, byUser]) =>
    Object.entries(byUser).map(([userId, role]) => {
      const account = SEED_ACCOUNTS.find((a) => String(a.id) === userId);
      return {
        _id: `role-${mapId}-${userId}`,
        mapId,
        userId,
        role,
        displayName: account
          ? `${account.firstName} ${account.lastName}`.trim()
          : userId,
        email: account?.email,
        addedBy: DEMO_ADMIN_USER_ID,
        addedAt: "2026-01-10T09:00:00.000Z",
      };
    })
);

function teamRows(): DemoTeamRow[] {
  return readCollection(LS.roles, DEMO_TEAM_SEED);
}

function membersOf(mapId: string): MapRoleEntry[] {
  return teamRows()
    .filter((m) => m.mapId === mapId)
    .map(({ mapId: _mapId, ...member }) => member);
}

export async function demoFetchMapRoles(mapId: string): Promise<MapRoleEntry[]> {
  return membersOf(mapId);
}

export async function demoAddMapRole(
  mapId: string,
  email: string,
  role: "viewer" | "reviewer" | "moderator" = "moderator",
  capabilities?: MapCapability[]
): Promise<MapRoleEntry[]> {
  const account = SEED_ACCOUNTS.find(
    (a) => a.email.trim().toLowerCase() === email.trim().toLowerCase()
  );
  if (!account) {
    throw new Error("No account found with that email address.");
  }
  const userId = String(account.id);
  const rows = teamRows();
  if (rows.some((m) => m.mapId === mapId && m.userId === userId)) {
    throw new Error("That user is already on this map's team.");
  }
  rows.push({
    _id: uid("role"),
    mapId,
    userId,
    role,
    ...(capabilities && capabilities.length ? { capabilities } : {}),
    displayName: `${account.firstName} ${account.lastName}`.trim(),
    email: account.email,
    addedBy: currentUserId() ?? DEMO_ADMIN_USER_ID,
    addedAt: new Date().toISOString(),
  });
  writeCollection(LS.roles, rows);
  return membersOf(mapId);
}

export async function demoUpdateMapRole(
  mapId: string,
  userId: string,
  patch: { role?: "viewer" | "reviewer" | "moderator"; capabilities?: MapCapability[] }
): Promise<MapRoleEntry[]> {
  const rows = teamRows();
  const row = rows.find((m) => m.mapId === mapId && m.userId === userId);
  if (!row) throw new Error("That user is not on this map's team.");
  if (patch.role) row.role = patch.role;
  // An explicit empty list means "no grants", as the API treats it.
  if (patch.capabilities !== undefined) {
    row.capabilities = patch.capabilities.length ? patch.capabilities : null;
  }
  writeCollection(LS.roles, rows);
  return membersOf(mapId);
}

export async function demoRemoveMapRole(
  mapId: string,
  userId: string
): Promise<void> {
  const rows = teamRows();
  const next = rows.filter((m) => !(m.mapId === mapId && m.userId === userId));
  if (next.length === rows.length) {
    throw new Error("That user is not on this map's team.");
  }
  writeCollection(LS.roles, next);
}


// Session-only map settings edit: writes onto the seeded document in DEMO_MAPS.
export async function demoUpdateMapSettings(
  mapId: string,
  input: Partial<MapDocument>
): Promise<MapDocument | null> {
  const map = DEMO_MAPS.find((m) => m._id === mapId);
  if (!map) return null;
  Object.assign(map, input);
  return map;
}

const mapSpots = (mapId: string) => spots().filter((s) => s.mapId === mapId);
const mapZones = (mapId: string) => zones().filter((z) => z.mapId === mapId);
const mapRoutes = (mapId: string) => routes().filter((r) => r.mapId === mapId);

export async function demoFetchAdminSpots(mapId: string): Promise<{
  spots: Spot[];
  pending: number;
  hidden: number;
  total: number;
}> {
  const list = mapSpots(mapId);
  return {
    spots: list,
    pending: list.filter((s) => s.moderation === "pending").length,
    hidden: list.filter((s) => s.hidden === true).length,
    total: list.length,
  };
}

export async function demoModerateSpot(
  spotId: string,
  moderation: Spot["moderation"]
): Promise<void> {
  const userId = currentUserId();
  const reviewedAt = new Date().toISOString();
  const target = spots().find((x) => x._id === spotId);
  if (target) {
    logDemoActivity({
      mapId: target.mapId,
      action: moderation === "approved" ? "spot.approve" : "spot.reject",
      targetType: "spot",
      targetId: spotId,
      targetName: target.name,
    });
    notifyDemoModeration("spot", target, moderation);
  }
  saveSpots(
    spots().map((s) =>
      s._id === spotId
        ? {
            ...s,
            moderation,
            reviewedBy: userId,
            reviewedAt,
            hidden: moderation === "approved" ? false : s.hidden,
          }
        : s
    )
  );
}

export async function demoSetSpotHidden(
  spotId: string,
  hidden: boolean
): Promise<void> {
  const target = spots().find((x) => x._id === spotId);
  if (target) {
    logDemoActivity({
      mapId: target.mapId,
      action: hidden ? "spot.hide" : "spot.restore",
      targetType: "spot",
      targetId: spotId,
      targetName: target.name,
    });
  }
  saveSpots(spots().map((s) => (s._id === spotId ? { ...s, hidden } : s)));
}

export async function demoUpdateSpotFields(
  spotId: string,
  fields: Partial<Spot>
): Promise<void> {
  saveSpots(spots().map((s) => (s._id === spotId ? { ...s, ...fields } : s)));
}

export async function demoFetchAdminZones(mapId: string): Promise<{
  zones: Zone[];
  pending: number;
  hidden: number;
  total: number;
}> {
  const list = mapZones(mapId);
  return {
    zones: list,
    pending: list.filter((z) => z.moderation === "pending").length,
    hidden: list.filter((z) => z.hidden === true).length,
    total: list.length,
  };
}

export async function demoModerateZone(
  zoneId: string,
  moderation: Zone["moderation"]
): Promise<void> {
  const target = zones().find((z) => z._id === zoneId);
  if (target) {
    logDemoActivity({
      mapId: target.mapId,
      action: moderation === "approved" ? "zone.approve" : "zone.reject",
      targetType: "zone",
      targetId: zoneId,
      targetName: target.name,
    });
    notifyDemoModeration("zone", target, moderation);
  }
  saveZones(
    zones().map((z) =>
      z._id === zoneId
        ? { ...z, moderation, hidden: moderation === "approved" ? false : z.hidden }
        : z
    )
  );
}

export async function demoSetZoneHidden(
  zoneId: string,
  hidden: boolean
): Promise<void> {
  const target = zones().find((z) => z._id === zoneId);
  if (target) {
    logDemoActivity({
      mapId: target.mapId,
      action: hidden ? "zone.hide" : "zone.restore",
      targetType: "zone",
      targetId: zoneId,
      targetName: target.name,
    });
  }
  saveZones(zones().map((z) => (z._id === zoneId ? { ...z, hidden } : z)));
}

export async function demoFetchAdminRoutes(mapId: string): Promise<{
  routes: Route[];
  pending: number;
  hidden: number;
  total: number;
}> {
  const list = mapRoutes(mapId);
  return {
    routes: list,
    pending: list.filter((r) => r.moderation === "pending").length,
    hidden: list.filter((r) => r.hidden === true).length,
    total: list.length,
  };
}

export async function demoModerateRoute(
  routeId: string,
  moderation: Route["moderation"]
): Promise<void> {
  const target = routes().find((r) => r._id === routeId);
  if (target) {
    logDemoActivity({
      mapId: target.mapId,
      action: moderation === "approved" ? "route.approve" : "route.reject",
      targetType: "route",
      targetId: routeId,
      targetName: target.name,
    });
    notifyDemoModeration("route", target, moderation);
  }
  saveRoutes(
    routes().map((r) =>
      r._id === routeId
        ? { ...r, moderation, hidden: moderation === "approved" ? false : r.hidden }
        : r
    )
  );
}

export async function demoSetRouteHidden(
  routeId: string,
  hidden: boolean
): Promise<void> {
  const target = routes().find((r) => r._id === routeId);
  if (target) {
    logDemoActivity({
      mapId: target.mapId,
      action: hidden ? "route.hide" : "route.restore",
      targetType: "route",
      targetId: routeId,
      targetName: target.name,
    });
  }
  saveRoutes(routes().map((r) => (r._id === routeId ? { ...r, hidden } : r)));
}

// Reports & bans live in their own localStorage collections.
export async function demoFetchAdminReports(
  mapId: string,
  status: "open" | "resolved" = "open"
): Promise<SpotReport[]> {
  return readCollection<SpotReport>(LS.reports, []).filter(
    (r) => r.mapId === mapId && r.status === status
  );
}

export async function demoResolveReport(reportId: string): Promise<void> {
  saveReports(
    readCollection<SpotReport>(LS.reports, []).map((r) =>
      r._id === reportId
        ? { ...r, status: "resolved", resolvedAt: new Date().toISOString() }
        : r
    )
  );
}

export async function demoFetchAdminBans(mapId: string): Promise<MapBan[]> {
  return readCollection<MapBan>(LS.bans, []).filter((b) => b.mapId === mapId);
}

export async function demoBanUser(
  mapId: string,
  userId: string,
  reason: string
): Promise<void> {
  const bans = readCollection<MapBan>(LS.bans, []);
  if (bans.some((b) => b.mapId === mapId && b.userId === userId)) return;
  logDemoActivity({
    mapId,
    action: "user.ban",
    targetType: "map",
    targetId: userId,
    targetName: userId,
    detail: reason.slice(0, 200),
  });
  writeCollection(LS.bans, [
    ...bans,
    {
      _id: uid("ban"),
      mapId,
      userId,
      reason,
      bannedBy: currentUserId() ?? "",
      createdAt: new Date().toISOString(),
    },
  ]);
}

export async function demoUnbanUser(
  mapId: string,
  userId: string
): Promise<void> {
  writeCollection(
    LS.bans,
    readCollection<MapBan>(LS.bans, []).filter(
      (b) => !(b.mapId === mapId && b.userId === userId)
    )
  );
}

export async function demoFetchAdminActivity(
  mapId: string,
  limit = 100,
  filters?: { action?: string; actorId?: string; dateFrom?: string; dateTo?: string }
): Promise<DemoActivity[]> {
  return readCollection<DemoActivity>(LS.activity, [])
    .filter((e) => e.mapId === mapId)
    .filter((e) => (filters?.action ? e.action === filters.action : true))
    .filter((e) => (filters?.actorId ? e.actorId === filters.actorId : true))
    .filter((e) => (filters?.dateFrom ? e.createdAt >= filters.dateFrom : true))
    .filter((e) => (filters?.dateTo ? e.createdAt <= filters.dateTo : true))
    .slice(0, limit);
}

// Per-contributor counts for the admin "Contributors" tab, aggregated from the
// same seeded collections the API route sums up.
export async function demoFetchMapContributors(mapId: string): Promise<
  {
    userId: string | null;
    spots: number;
    pending: number;
    approved: number;
    rejected: number;
    hidden: number;
    zones: number;
    routes: number;
    reviews: number;
    comments: number;
    photos: number;
    total: number;
    lastActive: string | null;
  }[]
> {
  const allSpots = spots().filter((s) => s.mapId === mapId);
  const spotIds = new Set(allSpots.map((s) => s._id));
  const allZones = zones().filter((z) => z.mapId === mapId);
  const allRoutes = routes().filter((r) => r.mapId === mapId);
  const allReviews = reviews().filter((r) => spotIds.has(r.spotId));
  const reviewIds = new Set(allReviews.map((r) => r._id));
  const allComments = comments().filter((c) => reviewIds.has(c.reviewId));
  const allPhotos = photos().filter((p) => spotIds.has(p.spotId));

  const rows = new Map<string, {
    userId: string | null;
    spots: number;
    pending: number;
    approved: number;
    rejected: number;
    hidden: number;
    zones: number;
    routes: number;
    reviews: number;
    comments: number;
    photos: number;
    total: number;
    lastActive: string | null;
  }>();

  const row = (userId: string | null) => {
    const key = userId ?? "anonymous";
    let r = rows.get(key);
    if (!r) {
      r = {
        userId,
        spots: 0,
        pending: 0,
        approved: 0,
        rejected: 0,
        hidden: 0,
        zones: 0,
        routes: 0,
        reviews: 0,
        comments: 0,
        photos: 0,
        total: 0,
        lastActive: null,
      };
      rows.set(key, r);
    }
    return r;
  };
  // Count one contribution and keep the newest date as "last active".
  const count = (
    userId: string | null,
    key: "zones" | "routes" | "reviews" | "comments" | "photos",
    date: string | null
  ) => {
    const r = row(userId);
    r[key] += 1;
    r.total += 1;
    if (date && (!r.lastActive || date > r.lastActive)) r.lastActive = date;
  };

  for (const spot of allSpots) {
    const r = row(spot.createdBy ?? null);
    r.spots += 1;
    r.total += 1;
    const mod = spot.moderation ?? "approved";
    if (mod === "pending") r.pending += 1;
    else if (mod === "rejected") r.rejected += 1;
    else r.approved += 1;
    if (spot.hidden) r.hidden += 1;
    if (!r.lastActive || spot.createdAt > r.lastActive) r.lastActive = spot.createdAt;
  }
  for (const zone of allZones) count(zone.createdBy ?? null, "zones", zone.createdAt);
  for (const route of allRoutes) count(route.createdBy ?? null, "routes", route.createdAt);
  for (const review of allReviews) count(review.user_fk ?? null, "reviews", review.date);
  for (const comment of allComments) count(comment.user_fk ?? null, "comments", comment.date);
  for (const photo of allPhotos) count(photo.uploader_fk ?? null, "photos", photo.date);

  return [...rows.values()].sort((a, b) => b.total - a.total);
}

// ---- Notifications (GET /api/notifications + PATCH) ----

export async function demoFetchNotifications(): Promise<{
  notifications: NotificationEntry[];
  unread: number;
}> {
  const userId = currentUserId();
  if (!userId) return { notifications: [], unread: 0 };
  const mine = notifications()
    .filter((n) => n.userId === userId)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  return {
    notifications: mine.slice(0, 30),
    unread: mine.filter((n) => !n.read).length,
  };
}

// Pass ids to mark just those; nothing to mark every unread one.
export async function demoMarkNotificationsRead(ids?: string[]): Promise<void> {
  const userId = currentUserId();
  if (!userId) return;
  const only = ids && ids.length > 0 ? new Set(ids) : null;
  saveNotifications(
    notifications().map((n) =>
      n.userId === userId &&
      !n.read &&
      (!only || (n._id !== undefined && only.has(n._id)))
        ? { ...n, read: true }
        : n
    )
  );
}
