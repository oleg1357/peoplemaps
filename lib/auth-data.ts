import seedAccounts from "./seed-accounts.json";

// Tiny demo-user seed, isolated from the rest of the demo data layer so the
// global AuthContext never drags in the larger seed arrays (places, reviews).

export interface AuthUser {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  userPassword: string;
}

// The six fake-email accounts, shared by demo mode (localStorage) and the
// real-DB seed (scripts/seed-users.mjs reads the same JSON), so both paths
// offer exactly the same people and roles.
export interface SeedAccount {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  role: "Owner" | "Moderator" | "Reviewer" | "Viewer" | "Contributor" | "Admin";
  hint: string;
  owns: string | null;
  roles: { slug: string; role: "viewer" | "reviewer" | "moderator" }[];
}

export const SEED_ACCOUNTS: SeedAccount[] = seedAccounts as SeedAccount[];

export const INITIAL_USERS: AuthUser[] = SEED_ACCOUNTS.map((account) => ({
  id: account.id,
  firstName: account.firstName,
  lastName: account.lastName,
  email: account.email,
  userPassword: account.password,
}));

export interface DemoAccount {
  role: "Owner" | "Moderator" | "Reviewer" | "Viewer" | "Admin" | "Contributor";
  name: string;
  email: string;
  password: string;
  hint: string;
}

// The sign-in shortcuts on /login (demo mode only), in the order the README
// lists them.
export const DEMO_ACCOUNTS: DemoAccount[] = SEED_ACCOUNTS.map((account) => ({
  role: account.role,
  name: `${account.firstName} ${account.lastName}`.trim(),
  email: account.email,
  password: account.password,
  hint: account.hint,
}));
