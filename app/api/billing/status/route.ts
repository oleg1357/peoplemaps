import { json } from "@/lib/api";
import { getAdminContext } from "@/lib/admin";
import { countOwnedMaps, getUserProfile, isPaidProfile } from "@/lib/billing";
import { FREE_PRIVATE_MAP_LIMIT, FREE_PUBLIC_MAP_LIMIT } from "@/lib/plan";
import { getPaddle, getProPriceId } from "@/lib/paddle";

// GET /api/billing/status -> the signed-in user's plan + public-map quota.
// The admin panel uses this to render the upgrade prompt and gate the private
// visibility option. Server-side enforcement lives in /api/admin/maps.
export async function GET(req: Request) {
  const ctx = await getAdminContext(req);
  if (!ctx.userId) {
    return json({ error: "You must be signed in to view billing." }, { status: 401 });
  }

  const [profile, publicMapCount, privateMapCount, priceId] = await Promise.all([
    getUserProfile(ctx.userId),
    countOwnedMaps(ctx.userId, "public"),
    countOwnedMaps(ctx.userId, "private"),
    getProPriceId(),
  ]);

  return json({
    plan: profile.plan,
    isPaid: isPaidProfile(profile),
    subscriptionStatus: profile.subscriptionStatus ?? null,
    publicMapCount,
    privateMapCount,
    freePublicLimit: FREE_PUBLIC_MAP_LIMIT,
    freePrivateLimit: FREE_PRIVATE_MAP_LIMIT,
    paddleConfigured: Boolean(getPaddle() && priceId),
  });
}