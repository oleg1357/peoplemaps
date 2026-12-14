// Checks the real backend before the app or the seed uses it: which keys are
// in .env.local, whether Mongo, Supabase and Sanity answer, and whether the
// app is set to follow them (NEXT_PUBLIC_BACKEND_LIVE=1) or run the demo.
// Run from the repo root: node scripts/check-backend.mjs
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { MongoClient } from "mongodb";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const envFile = join(root, ".env.local");
const env = {};
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const mark = (ok) => (ok ? "ok" : "missing");
const has = (k) => Boolean(env[k]);
const keys = [
  "NEXT_PUBLIC_BACKEND_LIVE",
  "MONGODB_URI",
  "NEXT_PUBLIC_SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "NEXT_PUBLIC_SANITY_PROJECT_ID",
  "NEXT_PUBLIC_SANITY_DATASET",
  "SANITY_API_WRITE_TOKEN",
  "ADMIN_USER_IDS",
];

console.log(".env.local", existsSync(envFile) ? "found" : "missing (copy .env.local.example)");
for (const key of keys) {
  const value = env[key];
  console.log(
    `${mark(has(key)).padEnd(8)} ${key}${value ? ` = ${value.length > 12 ? value.slice(0, 4) + "…" : value}` : ""}`
  );
}
console.log(
  `\nMode: ${env.NEXT_PUBLIC_BACKEND_LIVE === "1" ? "backend (the real database)" : "demo (localStorage)"}`
);

if (has("MONGODB_URI")) {
  try {
    const mongo = new MongoClient(env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
    await mongo.connect();
    await mongo.db().command({ ping: 1 });
    const db = mongo.db(env.MONGODB_DB || "peoplemaps");
    const [spots, roles] = await Promise.all([
      db.collection("spots").countDocuments(),
      db.collection("map_roles").countDocuments(),
    ]);
    console.log(`Mongo: ok (${spots} spots, ${roles} map roles)`);
    await mongo.close();
  } catch (err) {
    console.log(`Mongo: failed (${err.message})`);
  }
}

if (has("NEXT_PUBLIC_SUPABASE_URL") && has("SUPABASE_SERVICE_ROLE_KEY")) {
  try {
    const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data, error } = await sb.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (error) throw new Error(error.message);
    console.log(`Supabase: ok (${data.users.length} users)`);
  } catch (err) {
    console.log(`Supabase: failed (${err.message})`);
  }
}

if (has("NEXT_PUBLIC_SANITY_PROJECT_ID") && has("SANITY_API_WRITE_TOKEN")) {
  try {
    const sanity = createClient({
      projectId: env.NEXT_PUBLIC_SANITY_PROJECT_ID,
      dataset: env.NEXT_PUBLIC_SANITY_DATASET || "production",
      apiVersion: "2026-02-01",
      useCdn: false,
      token: env.SANITY_API_WRITE_TOKEN,
    });
    const maps = await sanity.fetch(`count(*[_type == "map"])`);
    console.log(`Sanity: ok (${maps} maps)`);
  } catch (err) {
    console.log(`Sanity: failed (${err.message})`);
  }
}
