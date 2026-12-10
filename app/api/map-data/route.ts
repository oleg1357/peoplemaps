import { COLLECTIONS } from "@/lib/mongodb";
import { withDb, json, error, publicContentFilter } from "@/lib/api";
import { getMap } from "@/lib/admin";
import type { Spot, Review, ReviewComment, SpotPhoto, Zone, Route, ReviewVote } from "@/lib/types";

const DEFAULT_SPOT_LIMIT = 2000;
const MAX_SPOT_LIMIT = 5000;

type Bbox = [number, number, number, number]; // south, west, north, east

// "s,w,n,e" — the visible map bounds. Anything malformed means no window.
function parseBbox(raw: string | null): Bbox | null {
  if (!raw) return null;
  const parts = raw.split(",").map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return null;
  const [south, west, north, east] = parts;
  if (south > north || west > east) return null;
  return [south, west, north, east];
}

// GET /api/map-data?mapId=<id>[&bbox=s,w,n,e][&limit=<n>][&spotsOnly=1]
// One request that loads everything the map view needs at once: the public
// spots for the map plus their reviews, comments, photos, zones and routes.
// `bbox` keeps only the spots inside the visible bounds and `limit` caps them
// (the response says how many the map has in total, and whether it was cut),
// so a map with tens of thousands of spots still loads fast. `spotsOnly=1`
// returns just that spot list, which is what panning a big map refetches.
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const mapId = searchParams.get("mapId");
  if (!mapId) return error("Missing mapId");

  const bbox = parseBbox(searchParams.get("bbox"));
  const rawLimit = Number(searchParams.get("limit"));
  const limit =
    Number.isFinite(rawLimit) && rawLimit > 0
      ? Math.min(Math.floor(rawLimit), MAX_SPOT_LIMIT)
      : DEFAULT_SPOT_LIMIT;
  const spotsOnly = searchParams.get("spotsOnly") === "1";

  return withDb(async (db) => {
    // Resolve the map's maxPhotosPerSpot setting for the photo slice limit.
    const mapDoc = await getMap(mapId);
    const maxPhotos = mapDoc?.maxPhotosPerSpot ?? 6;

    // Public map only shows spots that have been approved (or predate moderation)
    // and are not hidden. Pending and rejected spots are hidden from public views.
    const spotFilter = {
      ...publicContentFilter<Spot>(mapId),
      ...(bbox
        ? {
            lat: { $gte: bbox[0], $lte: bbox[2] },
            lng: { $gte: bbox[1], $lte: bbox[3] },
          }
        : {}),
    };
    const spotsCollection = db.collection<Spot>(COLLECTIONS.spots);
    const [spots, spotsTotal] = await Promise.all([
      spotsCollection
        .find(spotFilter)
        .sort({ createdAt: -1 })
        .limit(limit)
        .toArray(),
      spotsCollection.countDocuments(spotFilter),
    ]);
    const truncated = spots.length < spotsTotal;

    if (spotsOnly) {
      return json(
        { spots, total: spotsTotal, truncated },
        {
          headers: {
            // A moving viewport asks again for every pan, so this one stays
            // short-lived (the browser cache is not shared across requests).
            "Cache-Control": "public, max-age=30, s-maxage=30, stale-while-revalidate=120",
          },
        }
      );
    }

    // Public zones (same approval rule as spots).
    const zones = await db
      .collection<Zone>(COLLECTIONS.zones)
      .find(publicContentFilter<Zone>(mapId))
      .sort({ createdAt: -1 })
      .toArray();

    // Public routes (same approval rule as spots).
    const routes = await db
      .collection<Route>(COLLECTIONS.routes)
      .find(publicContentFilter<Route>(mapId))
      .sort({ createdAt: -1 })
      .toArray();

    const spotIds = spots.map((s) => s._id!.toString());

    const reviews = spotIds.length
      ? await db
          .collection<Review>(COLLECTIONS.reviews)
          .find({ spotId: { $in: spotIds } })
          .sort({ date: -1 })
          .toArray()
      : [];

    const reviewIds = reviews.map((r) => r._id!.toString());

    // Helpful-vote tallies per review. Attached here (one aggregation instead
    // of a request per review) so the panel can show counts immediately.
    const voteRows = reviewIds.length
      ? await db
          .collection<ReviewVote>(COLLECTIONS.votes)
          .aggregate<{ _id: string; count: number }>([
            { $match: { reviewId: { $in: reviewIds } } },
            { $group: { _id: "$reviewId", count: { $sum: 1 } } },
          ])
          .toArray()
      : [];
    const votesByReview = new Map(voteRows.map((v) => [v._id, v.count]));
    const reviewsWithVotes = reviews.map((r) => ({
      ...r,
      helpfulCount: votesByReview.get(r._id!.toString()) ?? 0,
    }));

    const comments = reviewIds.length
      ? await db
          .collection<ReviewComment>(COLLECTIONS.comments)
          .find({ reviewId: { $in: reviewIds } })
          .sort({ date: 1 })
          .toArray()
      : [];

    // Photos are data URLs and can be large. The map payload only carries photo
    // metadata (id, spotId, date); the actual image bytes are served lazily per
    // spot via GET /api/photos when its details open. Bound each spot to its
    // most recent few photos so the count stays honest and the response scales
    // with the number of spots, not with someone having uploaded a huge pile.
    const photos = spotIds.length
      ? await db
          .collection<SpotPhoto>(COLLECTIONS.photos)
          .aggregate<SpotPhoto>([
            { $match: { spotId: { $in: spotIds } } },
            { $sort: { date: -1 } },
            { $group: { _id: "$spotId", docs: { $push: "$$ROOT" } } },
            { $project: { docs: { $slice: ["$docs", maxPhotos] } } },
            { $unwind: "$docs" },
            { $replaceRoot: { newRoot: "$docs" } },
            { $project: { dataUrl: 0 } },
          ])
          .toArray()
      : [];

    return json(
      {
        spots,
        reviews: reviewsWithVotes,
        comments,
        photos,
        zones,
        routes,
        spotsTotal,
        spotsTruncated: truncated,
      },
      {
        headers: {
          // Public GET — max-age lets repeat visits within a minute be served
          // from the browser cache (zero requests), s-maxage/SWR cover the next
          // 10 min from the Vercel CDN without a fresh serverless invocation.
          "Cache-Control": "public, max-age=60, s-maxage=60, stale-while-revalidate=600",
        },
      }
    );
  });
}