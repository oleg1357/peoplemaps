// Plan limits, shared by the server's quota checks and the admin UI. Kept
// apart from lib/billing.ts (which imports the database and Sanity) so the
// client bundle can read the numbers without pulling those in.

// Free plan: how many maps a user may own, counted per visibility. Pro lifts
// both limits.
export const FREE_PUBLIC_MAP_LIMIT = 2;
export const FREE_PRIVATE_MAP_LIMIT = 1;

// The message a blocked map owner sees, for the visibility they ran out of.
export function quotaMessage(
  isPublic: "public" | "private",
  limit: number
): string {
  if (isPublic === "private") {
    return limit === 1
      ? "Free accounts can have one private map. Upgrade to Pro for more."
      : `Free accounts can have up to ${limit} private maps. Upgrade to Pro for more.`;
  }
  return `Free accounts can have up to ${limit} public maps. Upgrade to Pro for more.`;
}
