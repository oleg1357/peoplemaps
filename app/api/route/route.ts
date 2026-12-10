import { error, isValidLatLng, json, rateLimitByIp } from "@/lib/api";
import { fetchRoadRoute, isRouteProfile } from "@/lib/routing";

// POST /api/route  { from: [lat, lng], to: [lat, lng], profile }
// A road route between two points, from the public OSRM servers (OpenStreetMap
// data © OpenStreetMap contributors, ODbL 1.0). Proxied through the app so a
// map page only ever talks to its own origin: no CORS to rely on, one place to
// throttle the lookups, and a cache in front of the routing service.
export async function POST(req: Request) {
  const lim = await rateLimitByIp(req, 30, 60_000, "road-route");
  if (!lim.ok) return error("Too many directions. Try again shortly.", 429);

  const body = (await req.json().catch(() => ({}))) as {
    from?: unknown;
    to?: unknown;
    profile?: unknown;
  };
  if (!isValidLatLng(body.from) || !isValidLatLng(body.to)) {
    return error("Missing from/to coordinates");
  }
  const profile = isRouteProfile(body.profile) ? body.profile : "driving";

  try {
    const route = await fetchRoadRoute(body.from, body.to, profile);
    return json(route, {
      // The same pair and profile always gives the same road: a day is safe.
      headers: {
        "Cache-Control":
          "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400",
      },
    });
  } catch (err) {
    return error(
      err instanceof Error ? err.message : "No road route was found.",
      502
    );
  }
}
