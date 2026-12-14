// Tiny demo-user seed, isolated from the rest of the demo data layer so the
// global AuthContext never drags in the larger seed arrays (places, reviews).

export interface AuthUser {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  userPassword: string;
}

// Four accounts, so every side of the app can be tried in demo mode: the
// owner of the seeded maps, a moderator and a viewer on them, and a global
// admin. Their standing is seeded in lib/demo-data.ts (DEMO_MAP_ROLES).
export const INITIAL_USERS: AuthUser[] = [
  { id: 1, firstName: "PeopleMaps", lastName: "Demo", email: "demo@peoplemaps.app", userPassword: "demo123" },
  { id: 5, firstName: "Mia", lastName: "Moderator", email: "moderator@peoplemaps.app", userPassword: "moderator123" },
  { id: 6, firstName: "Vik", lastName: "Viewer", email: "viewer@peoplemaps.app", userPassword: "viewer123" },
  { id: 7, firstName: "Ada", lastName: "Admin", email: "admin@peoplemaps.app", userPassword: "admin123" },
  { id: 8, firstName: "Ravi", lastName: "Reviewer", email: "reviewer@peoplemaps.app", userPassword: "reviewer123" },
  { id: 9, firstName: "Cleo", lastName: "Contributor", email: "contributor@peoplemaps.app", userPassword: "contributor123" },
];

export interface DemoAccount {
  role: "Owner" | "Moderator" | "Reviewer" | "Viewer" | "Admin" | "Contributor";
  name: string;
  email: string;
  password: string;
  hint: string;
}

// The sign-in shortcuts on /login (demo mode only), in the order the README
// lists them.
export const DEMO_ACCOUNTS: DemoAccount[] = [
  { role: "Owner", name: "PeopleMaps Demo", email: "demo@peoplemaps.app", password: "demo123", hint: "runs Copenhagen Groceries" },
  { role: "Moderator", name: "Mia Moderator", email: "moderator@peoplemaps.app", password: "moderator123", hint: "approves and moderates its spots" },
  { role: "Reviewer", name: "Ravi Reviewer", email: "reviewer@peoplemaps.app", password: "reviewer123", hint: "approves and rejects spots, no editing" },
  { role: "Viewer", name: "Vik Viewer", email: "viewer@peoplemaps.app", password: "viewer123", hint: "reads a map and changes nothing" },
  { role: "Contributor", name: "Cleo Contributor", email: "contributor@peoplemaps.app", password: "contributor123", hint: "no maps of their own yet" },
  { role: "Admin", name: "Ada Admin", email: "admin@peoplemaps.app", password: "admin123", hint: "manages every map" },
];
