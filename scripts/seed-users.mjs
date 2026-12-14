// One-off seed for the LIVE backend: the same fake-email accounts the demo
// mode ships (lib/auth-data.ts), so every flow can be tested for real —
// the owner, a moderator, a reviewer, a viewer, a contributor and a global
// admin, with their roles on the seeded maps.
//
// - Accounts go to Supabase (via the service-role admin API; the password is
//   set again on an account that already exists, so the credentials stay).
// - Map roles go to MongoDB `map_roles`; the map ids come from Sanity by slug.
// - The admin is a global admin only through ADMIN_USER_IDS, so the script
//   prints the id to add there.
//
// Idempotent: existing accounts are reused and existing role rows skipped.
// Run from repo root: node scripts/seed-users.mjs
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { MongoClient } from "mongodb";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// ---- .env.local loader (no dotenv dependency) ----
const env = {};
for (const line of readFileSync(join(root, ".env.local"), "utf8").split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
  if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}
const need = (k) => {
  if (!env[k]) {
    console.error(`Missing ${k} in .env.local`);
    process.exit(1);
  }
  return env[k];
};

const supabaseUrl = need("NEXT_PUBLIC_SUPABASE_URL");
const serviceKey = need("SUPABASE_SERVICE_ROLE_KEY");
const uri = need("MONGODB_URI");
const dbName = env["MONGODB_DB"] || "peoplemaps";

// Keep in sync with lib/auth-data.ts.
const ACCOUNTS = [
  {
    firstName: "PeopleMaps",
    lastName: "Demo",
    email: "demo@peoplemaps.app",
    password: "demo123",
    hint: "owner of Copenhagen Groceries",
    roles: [],
  },
  {
    firstName: "Mia",
    lastName: "Moderator",
    email: "moderator@peoplemaps.app",
    password: "moderator123",
    hint: "moderator on the groceries",
    roles: [{ slug: "copenhagen-groceries", role: "moderator" }],
  },
  {
    firstName: "Ravi",
    lastName: "Reviewer",
    email: "reviewer@peoplemaps.app",
    password: "reviewer123",
    hint: "reviewer on the groceries and the coffee map",
    roles: [
      { slug: "copenhagen-groceries", role: "reviewer" },
      { slug: "best-coffee", role: "reviewer" },
    ],
  },
  {
    firstName: "Vik",
    lastName: "Viewer",
    email: "viewer@peoplemaps.app",
    password: "viewer123",
    hint: "viewer on the groceries, the street food and the parks",
    roles: [
      { slug: "copenhagen-groceries", role: "viewer" },
      { slug: "street-food", role: "viewer" },
      { slug: "hidden-parks", role: "viewer" },
    ],
  },
  {
    firstName: "Cleo",
    lastName: "Contributor",
    email: "contributor@peoplemaps.app",
    password: "contributor123",
    hint: "a plain member with no maps of their own",
    roles: [],
  },
  {
    firstName: "Ada",
    lastName: "Admin",
    email: "admin@peoplemaps.app",
    password: "admin123",
    hint: "global admin (add its id to ADMIN_USER_IDS)",
    roles: [],
  },
];

const bar = "-".repeat(78);
console.log(bar);
console.log("Seeding fake-email accounts for local/staging testing only");
console.log(bar);

const sb = createClient(supabaseUrl, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

// GoTrue has no "look up by email", so page the directory once.
const byEmail = new Map();
for (let page = 1; page <= 10; page++) {
  const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 1000 });
  if (error) {
    console.error(`Could not list Supabase users: ${error.message}`);
    process.exit(1);
  }
  for (const user of data.users ?? []) {
    if (user.email) byEmail.set(user.email.toLowerCase(), user);
  }
  if (!data.users?.length) break;
}

const userIds = new Map();
for (const account of ACCOUNTS) {
  const email = account.email.toLowerCase();
  let user = byEmail.get(email);
  if (!user) {
    const { data, error } = await sb.auth.admin.createUser({
      email,
      password: account.password,
      email_confirm: true,
      user_metadata: { first_name: account.firstName, last_name: account.lastName },
    });
    if (error) {
      console.error(`Could not create ${email}: ${error.message}`);
      process.exit(1);
    }
    user = data.user;
  } else {
    // Keep the printed password true even for an account made earlier.
    const { error } = await sb.auth.admin.updateUserById(user.id, {
      password: account.password,
      email_confirm: true,
      user_metadata: { first_name: account.firstName, last_name: account.lastName },
    });
    if (error) console.warn(`Could not reset ${email}: ${error.message}`);
  }
  userIds.set(email, user.id);
}

// Map ids by slug come from Sanity (the map documents).
const hasSanity =
  Boolean(env.NEXT_PUBLIC_SANITY_PROJECT_ID) && Boolean(env.SANITY_API_WRITE_TOKEN);
let sanity = null;
if (hasSanity) {
  sanity = createClient({
    projectId: env.NEXT_PUBLIC_SANITY_PROJECT_ID,
    dataset: env.NEXT_PUBLIC_SANITY_DATASET || "production",
    apiVersion: "2026-02-01",
    useCdn: false,
    token: env.SANITY_API_WRITE_TOKEN,
  });
}

const mongo = new MongoClient(uri);
await mongo.connect();
const db = mongo.db(dbName);
const roles = db.collection("map_roles");
const spots = db.collection("spots");

const mapIds = new Map();
if (sanity) {
  const slugs = [...new Set(ACCOUNTS.flatMap((a) => a.roles.map((r) => r.slug)))];
  for (const slug of slugs) {
    const id = await sanity.fetch(
      `*[_type == "map" && slug.current == $slug][0]._id`,
      { slug }
    );
    if (id) mapIds.set(slug, id);
    else console.warn(`No map document for slug "${slug}" — run the map seed first.`);
  }
}

const addedBy = userIds.get("demo@peoplemaps.app");
for (const account of ACCOUNTS) {
  const userId = userIds.get(account.email.toLowerCase());
  for (const { slug, role } of account.roles) {
    const mapId = mapIds.get(slug);
    if (!mapId) continue;
    const exists = await roles.findOne({ mapId, userId });
    if (exists) continue;
    await roles.insertOne({
      mapId,
      userId,
      role,
      displayName: `${account.firstName} ${account.lastName}`.trim(),
      addedBy,
      addedAt: new Date().toISOString(),
    });
  }
}

// A couple of spots owned by the contributor, so "my activity" has something
// on the first sign-in (only when the groceries map holds spots).
const contributorId = userIds.get("contributor@peoplemaps.app");
const groceriesId = mapIds.get("copenhagen-groceries");
if (groceriesId && contributorId) {
  const mine = await spots.countDocuments({ mapId: groceriesId, createdBy: contributorId });
  if (mine === 0) {
    await spots.insertOne({
      mapId: groceriesId,
      name: "Cleo's Corner Shop",
      street: "Blågårdsgade 12",
      city: "Copenhagen",
      zip: 2200,
      lat: 55.6903,
      lng: 12.5535,
      priceLevel: 0,
      hoursNote: "Mon–Sat 09–19",
      tags: ["greengrocer", "local"],
      tip: "The owner keeps the good apples behind the counter.",
      status: "open",
      marker: "🛒",
      markerColor: "#61C67A",
      createdBy: contributorId,
      moderation: "approved",
      createdAt: new Date().toISOString(),
    });
  }
}

await mongo.close();

console.log(bar);
for (const account of ACCOUNTS) {
  const id = userIds.get(account.email.toLowerCase());
  const roleText = account.roles.length
    ? account.roles.map((r) => `${r.role} on ${r.slug}`).join(", ")
    : "no map roles";
  console.log(`${account.email.padEnd(30)} ${account.password.padEnd(16)} ${roleText}`);
  if (account.email === "admin@peoplemaps.app") {
    console.log(`  → add ${id} to ADMIN_USER_IDS to make this account a global admin.`);
  }
}
console.log(bar);
console.log("For local/staging only: these passwords are public, never use them in production.");
