// Puts the six fake-email test accounts into the REAL backend, with their
// ranks on the seeded maps, so every flow can be tested end to end.
//
// - Accounts go to Supabase through the service-role admin API (the password
//   is set again on an account that exists, so these credentials stay true).
// - The maps and their spots come from scripts/seed-community-maps.mjs; this
//   script runs it when Sanity has no map yet or Mongo has no spot, so one
//   command fills an empty backend.
// - The owner gets Copenhagen Groceries (ownerId + ownerName on the map), the
//   team members get a row in Mongo's map_roles, and the contributor gets a
//   spot of their own (so "my activity" has something on first sign-in).
//
// Idempotent. Run from the repo root, with the backend keys in .env.local:
//   node scripts/seed-users.mjs
// The account list lives in lib/seed-accounts.json (the demo mode uses the
// same file). For local and staging only: these passwords are public.
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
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
const missing = [];
const need = (k) => {
  if (!env[k]) missing.push(k);
  return env[k];
};

const supabaseUrl = need("NEXT_PUBLIC_SUPABASE_URL");
const serviceKey = need("SUPABASE_SERVICE_ROLE_KEY");
const uri = need("MONGODB_URI");
const dbName = env["MONGODB_DB"] || "peoplemaps";
const sanityProject = need("NEXT_PUBLIC_SANITY_PROJECT_ID");
const sanityToken = need("SANITY_API_WRITE_TOKEN");
const sanityDataset = env["NEXT_PUBLIC_SANITY_DATASET"] || "production";

if (missing.length) {
  console.error("The real backend needs these keys in .env.local:");
  for (const key of missing) console.error(`  ${key}`);
  console.error("\nSee .env.local.example. Never commit .env.local.");
  process.exit(1);
}

const bar = "-".repeat(78);
const accounts = JSON.parse(
  readFileSync(join(root, "lib/seed-accounts.json"), "utf8")
);

const runSeedMaps = () => {
  console.log("Seeding the maps and their spots first…");
  const res = spawnSync(process.execPath, [join(root, "scripts/seed-community-maps.mjs")], {
    cwd: root,
    stdio: "inherit",
  });
  if (res.status !== 0) {
    console.error("The map seed failed — fix it and run this script again.");
    process.exit(1);
  }
};

const sanity = createClient({
  projectId: sanityProject,
  dataset: sanityDataset,
  apiVersion: "2026-02-01",
  useCdn: false,
  token: sanityToken,
});

const sb = createClient(supabaseUrl, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const mongo = new MongoClient(uri);
await mongo.connect();
const db = mongo.db(dbName);

// 1. Maps and spots: an empty backend gets the community seed first.
const mapCount = await sanity.fetch(`count(*[_type == "map"])`);
const spotCount = await db.collection("spots").countDocuments();
if (!mapCount || !spotCount) runSeedMaps();

// 2. The six accounts: look the directory up once, create what is missing.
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
for (const account of accounts) {
  const email = account.email.toLowerCase();
  const metadata = {
    first_name: account.firstName,
    last_name: account.lastName,
  };
  let user = byEmail.get(email);
  if (!user) {
    const { data, error } = await sb.auth.admin.createUser({
      email,
      password: account.password,
      email_confirm: true,
      user_metadata: metadata,
    });
    if (error) {
      console.error(`Could not create ${email}: ${error.message}`);
      process.exit(1);
    }
    user = data.user;
    console.log(`Created ${email}`);
  } else {
    const { error } = await sb.auth.admin.updateUserById(user.id, {
      password: account.password,
      email_confirm: true,
      user_metadata: metadata,
    });
    if (error) console.warn(`Could not reset ${email}: ${error.message}`);
  }
  userIds.set(email, user.id);
}

// 3. The owner's map (the team roles below are resolved by the same slugs).
const owner = accounts.find((a) => a.owns);
const ownerId = userIds.get(owner.email.toLowerCase());
const ownerMapId = await sanity.fetch(
  `*[_type == "map" && slug.current == $slug][0]._id`,
  { slug: owner.owns }
);
if (!ownerMapId) {
  console.error(`No map document for "${owner.owns}" — the seed did not create it.`);
} else {
  await sanity
    .patch(ownerMapId)
    .set({ ownerId, ownerName: `${owner.firstName} ${owner.lastName}`.trim() })
    .commit();
}

// 4. Team roles on the maps.
const roles = db.collection("map_roles");
for (const account of accounts) {
  const userId = userIds.get(account.email.toLowerCase());
  for (const { slug, role } of account.roles) {
    const mapId = await sanity.fetch(
      `*[_type == "map" && slug.current == $slug][0]._id`,
      { slug }
    );
    if (!mapId) {
      console.warn(`No map for slug "${slug}" — skipped ${account.email}.`);
      continue;
    }
    const exists = await roles.findOne({ mapId, userId });
    if (exists) continue;
    await roles.insertOne({
      mapId,
      userId,
      role,
      displayName: `${account.firstName} ${account.lastName}`.trim(),
      addedBy: ownerId,
      addedAt: new Date().toISOString(),
    });
  }
}

// 5. A spot of the contributor's own, so their activity is not empty.
const contributor = accounts.find((a) => a.role === "Contributor");
const contributorId = userIds.get(contributor.email.toLowerCase());
const groceriesId = await sanity.fetch(
  `*[_type == "map" && slug.current == "copenhagen-groceries"][0]._id`
);
if (groceriesId && contributorId) {
  const mine = await db
    .collection("spots")
    .countDocuments({ mapId: groceriesId, createdBy: contributorId });
  if (mine === 0) {
    await db.collection("spots").insertOne({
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
for (const account of accounts) {
  const rolesText = account.roles.length
    ? account.roles.map((r) => `${r.role} on ${r.slug}`).join(", ")
    : account.owns
      ? `owns ${account.owns}`
      : "no map roles";
  console.log(
    `${account.email.padEnd(30)} ${account.password.padEnd(16)} ${rolesText}`
  );
}
const adminId = userIds.get("admin@peoplemaps.app");
console.log(bar);
console.log("They are in the real database now. To sign in with them:");
console.log("  NEXT_PUBLIC_BACKEND_LIVE=1 in .env.local, then restart npm run dev.");
console.log(`  ADMIN_USER_IDS=${adminId} (so admin@peoplemaps.app manages every map).`);
console.log("Local/staging only: these passwords are public, never use them in production.");
