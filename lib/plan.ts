// The flat map limit, shared by the server's quota check and the admin UI.
// Kept apart from the database and Sanity code (lib/admin.ts) so the client
// bundle can read the number without pulling those in. There is no paid plan
// for now, so nothing lifts the limit.

// How many maps one person may own — public or private, counted together.
export const OWNED_MAP_LIMIT = 5;

export function mapsLeft(owned: number): number {
  return Math.max(0, OWNED_MAP_LIMIT - owned);
}

export function atMapLimit(owned: number): boolean {
  return owned >= OWNED_MAP_LIMIT;
}

// The message a blocked map owner sees: five maps is the limit, so creating
// another means deleting one.
export function quotaMessage(owned: number): string {
  return `You can own up to ${OWNED_MAP_LIMIT} maps (you already own ${owned}). Delete one to make room for another.`;
}
