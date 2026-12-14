import { json } from "@/lib/api";
import { getAdminContext, countOwnedMaps } from "@/lib/admin";
import { OWNED_MAP_LIMIT } from "@/lib/plan";

// GET /api/maps/quota -> how many maps the signed-in person owns, and the
// most they may (a flat five, public or private; see lib/plan.ts).
export async function GET(req: Request) {
  const ctx = await getAdminContext(req);
  if (!ctx.userId) {
    return json({ error: "You must be signed in to see your maps." }, { status: 401 });
  }
  return json({ owned: await countOwnedMaps(ctx.userId), limit: OWNED_MAP_LIMIT });
}
