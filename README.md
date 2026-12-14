# PeopleMaps

PeopleMaps is a collaborative map of spots maintained by the people who use them. It started as a recreation of a dumpster-diving thesis project and has been generalized into a people-managed maps app: browse spots, rate and review them, keep their status up to date, and mark helpful reviews.

## Tech stack

- **Next.js 16** (App Router) with TypeScript
- **Leaflet / react-leaflet** for the interactive maps
- **MongoDB** backend (option 1) with a REST API in `app/api`
- **Supabase** for authentication (session cookie / Bearer JWT)
- **Sanity** for content/Studio configuration
- **localStorage** demo mode — no backend needed

## Modes

- **Backend mode** — set `NEXT_PUBLIC_BACKEND_LIVE=1` and provide MongoDB, Supabase and Sanity credentials (see `.env.local.example`). The home page is powered by the API routes and auth
- **Demo mode** — the default. Data lives in `localStorage` and is seeded on first load

Both modes share the same UI components; the `backendLive` flag in `lib/api-client.ts` decides which data source the map follows.

## Features

- Interactive map of spots (Leaflet / react-leaflet) with ratings, reviews, status (open / closed / unknown) and rich detail fields — price level, opening hours, tags and insider tips
- Add new spots, search by name/city/street/tags (tags read as plain labels, no `#`), and pick a marker icon and colour
- A clean spot card: its status, price and hours as a small fact list, its tags as labels, the insider tip, the photos people saved (with an "Add photo" slot) and its reviews — the same card a visitor reads and an author edits
- A universal spot builder: the same form adds a spot on the map and edits one its author owns, with a row of presets (café, restaurant, bakery, bar, groceries, market, park, sightseeing, street art, drinking water, shop, stay, health, sport, music, hidden gem) that paint the pin and start the tags and hours, plus every field a map can require — name, street, city, ZIP, price level, hours, tags (with the map's suggestions), insider tip and the pin's emoji/colour
- Community tools: rate and review, comment on reviews, save photos to a spot (downscaled in the browser, up to the map's limit), and vote on "helpful" reviews
- Collaborative maps with zones (polygons _and_ circles by centre + radius) and routes (polylines with direction arrows) drawn on the map
- Shape tools: click-to-snap to spots and existing corners, self-crossing outlines rejected, dense outlines simplified, duplicate clicks dropped, and route/shape sizes (area, radius, length) in every tooltip
- Editing shapes after drawing: click a zone or route to rename, describe, recolour, re-value, resize a circle's radius, redraw its outline, hide/approve it (moderators) or delete it
- Choropleth zone overlay: color-encode zones by a numeric value (rent/price/rating) with a legend, trust counts and freshness. Zone values auto-aggregate from the spots inside each zone (or from a hand-entered value in the draw form), and the metric + color ramp are per-map settings
- Layer panel: independent toggles for spots / zones / routes, the choropleth overlay with a live ramp picker, a value heatmap (canvas via `leaflet.heat`, grid fallback), and a list of the map's zones and routes so they can be opened with the keyboard
- Map toolbar for finding things on a big map: search shows a live match count in the field (a quiet 0 when nothing matches), Enter opens the first match, "show every spot" fits the map to the filtered spots in the area the map's toolbar, filters, notes and rail leave clear, and the selected spot's pin gets a ring; a spot the search hides closes its panel with it
- Big maps load only the spots in view: `GET /api/map-data` takes `bbox` + `limit` and says how many spots a map holds, the map refetches as it moves, and one view alone that is too large says so
- Measurement tools: click-to-measure distance and area straight on the map (transient, nothing saved) with segment labels, a follow-mouse preview, metric/imperial units, and "save as zone/route" (areas use the spherical ring formula, so map-aligned boxes measure correctly)
- Per-map configuration: category + tags for discovery, collaboration modes (anyone / logged-in / owner & moderators only), clustering, welcome message and add-spot instructions, contact/website links
- Pin options for map creators: pin size (30/38/46 px), spot names kept beside the pins (a plain label, the card still opens on click), and "open framed on every spot" instead of the default center + zoom
- More display options per map: a pin shape (circle / square / dot), a status ring around each pin, the zones' names as pills at their centres, direction arrows along the routes, and the choropleth legend — each one switched by the map's owner
- Directions: automatic road routes between A and B from the public OSRM servers (OpenStreetMap data, ODbL) — click a point or a spot for each end, pick driving / walking / cycling (a per-map default), read the distance and time, and "Save as route" to keep the road on the map. `POST /api/route` proxies the lookups, so the page only talks to its own origin
- Map chrome for map creators: wheel zoom, the zoom buttons, a scale bar and the map's units (metric or imperial, for the measure card, zone sizes and route lengths), the tag/rating filter card, the action rail (measure, draw, add), and whether visitors may change a spot's status or report a spot (hidden in the panel and refused by the API)
- Moderation: map owners and moderators can approve, reject, hide or destroy spots, zones and routes; report and ban systems; an activity/audit log — the panel administers the seeded maps in demo mode too
- Roles: a map's owner manages the map itself (settings, team, deletion), its moderators get content control (and may import), reviewers approve and reject, and viewers read and export — each sees only the maps they hold a role on, with the role beside its name, and the admin sees them all
- Notifications: the bell in the nav tells a contributor when their spot/zone/route was approved or rejected, and when someone replies to their review (unread badge, mark one/all as read)
- Accessible panels: the spot and shape panels trap Tab, close on Escape and hand focus back to the map; map messages are announced, and the Layers panel lists zones and routes so they can be opened without aiming at their outline
- Export and import: owners and moderators download a map as GeoJSON (spots, polygons, circles as rings and routes as lines) or as one CSV table of spots, zones and routes, and import a GeoJSON file back (points become spots, polygons zones and lines routes; works in demo mode too)
- Map ownership: one person can own up to **5 maps**, public or private, counted together — switching a map's visibility changes nothing, and creating a sixth says to delete one. There are no paid plans for now; the dashboard header and the create form show the count
- Cover images per map, permalink slugs and a public profile / "my contributions" page
- Home-page discovery with category filtering
- Photo uploads are downscaled in the browser (1280 px, JPEG) before they are stored, so they stay small
- Light/dark theme, with the Geist font self-hosted in `app/fonts` (SIL OFL) so builds and pages need no Google Fonts request

## Demo accounts

Six fake-email accounts, one click each on **/login** (demo mode), so every side of the app can be tried — and the same six in the real database:

| Role | Email | Password | What it can do |
| --- | --- | --- | --- |
| Owner | `demo@peoplemaps.app` | `demo123` | runs Copenhagen Groceries: every admin view, settings and team |
| Moderator | `moderator@peoplemaps.app` | `moderator123` | moderator on the groceries, reviewer on the coffee map: approves, edits and hides spots, but no settings or team |
| Reviewer | `reviewer@peoplemaps.app` | `reviewer123` | reviewer on the groceries and the coffee map: approves and rejects, but cannot edit a spot |
| Viewer | `viewer@peoplemaps.app` | `viewer123` | reads the groceries, the street food and the parks, and changes nothing |
| Contributor | `contributor@peoplemaps.app` | `contributor123` | a plain member: a profile, no maps of their own |
| Admin | `admin@peoplemaps.app` | `admin123` | runs every seeded map, its owner's included |

### In the real database

The same six accounts go into the **real backend** with one command. Put the
keys in `.env.local` (it is git-ignored; see `.env.local.example`), then:

```bash
npm run check:backend   # says which keys are missing and what answers
npm run seed:users      # the maps, their spots and the six accounts
```

`seed:users` ([scripts/seed-users.mjs](scripts/seed-users.mjs)) fills an empty
backend first (`npm run seed:maps`: the map documents in Sanity and their
spots, zones, routes and photos in MongoDB), creates the six accounts in
Supabase (the password is set again on accounts that already exist), makes the
owner account own Copenhagen Groceries, writes the team roles to Mongo's
`map_roles`, and gives the contributor a spot of their own. It then prints the
table above and the admin's user id for `ADMIN_USER_IDS`. Finally set
`NEXT_PUBLIC_BACKEND_LIVE=1` in `.env.local` and restart `npm run dev`.

It is idempotent and meant for local and staging only — these passwords are
public, so never seed them in production.

## Getting started

```bash
npm install
npm run dev
```

Open http://localhost:3000. All data is seeded into `localStorage` in demo mode.

### Scripts

- `npm run dev` — start the dev server
- `npm run build` — production build
- `npm run lint` — ESLint
- `npm test` — unit tests (Vitest)
- `npm run test:watch` — tests in watch mode
- `npm run test:e2e` — end-to-end tests (Playwright; uses the installed Chrome, or Playwright's Chromium in CI)
- `npm run check:backend` — says which backend keys `.env.local` is missing and whether Mongo, Supabase and Sanity answer
- `npm run seed:maps` — puts the maps and their spots into the real backend
- `npm run seed:users` — puts the six fake-email test accounts and their roles into the real backend

### Tests

`npm test` runs the Vitest suite in `lib/*.test.ts`: the geodesy (point in
polygon/circle, zone aggregation, area/length, self-intersection, snapping,
simplification), the colour ramps/legend, the role capabilities, the marker
catalog, the GeoJSON import, the road routing (URL, response parsing, time)
the map limit (five maps, what is left) and the spot builder's presets (their pins, the
tags they start, the hours they fill and the cap on tags). `npm run test:e2e` drives the demo in a
browser (Playwright, `e2e/`), from both sides:

- `visitor.spec.ts` — the plain visitor: the home page's category filter, a
  map opened from a card, its search count and Enter shortcut, a spot's panel
  read without an account, the sign-in prompt before adding a spot, About, the
  404, a wrong password, the protected pages, and a new account signing up
  and out
- `member.spec.ts` — a signed-in contributor: adding a spot and finding it in
  "my activity", picking a preset in the builder and rewriting the spot in the
  same builder, reporting another person's spot and the owner resolving it,
  keeping a spot's status up to date (and after a reload), and a zone opened
  from the Layers list, a photo saved to a spot (and kept after a reload),
  and the map's tag filters reading without a `#`
- `admin.spec.ts` — the map's owner: the Map admin tab and its tools, hiding,
  editing and destroying a spot (with the activity log), importing a GeoJSON
  file, banning and unbanning a user, the per-map display options showing up
  on the map, the five-map limit and the demo's create-map error, and the
  zones, routes and contributors views
- `roles.spec.ts` — the demo's accounts, one click each on the login page:
  the owner's own map with every view, a viewer who reads the lists and
  changes nothing, a moderator who hides and restores a spot but has no
  settings, a reviewer who approves but cannot edit, and the admin who opens
  any map's settings
- `demo.spec.ts`, `spot.spec.ts`, `shape.spec.ts` — the home listing and the
  demo notifications, a spot deep link with a review and its Escape handling,
  and a zone renamed from the Layers list

`npx tsc --noEmit` type-checks the whole app, and
`.github/workflows/ci.yml` runs lint + types + tests + build, then the e2e
suite, on every push.

### Seeding real places

`node scripts/fetch-osm-geojson.mjs` fills the maps from OpenStreetMap: it asks
Nominatim (at most one request a second) for supermarkets, cafés, parks, food
halls, drinking fountains and late-night kitchens inside central Copenhagen and
writes one GeoJSON file per map to `public/osm/*.json` (also seeded into the
demo maps, so they open populated). Import them again through **Map admin →
Import GeoJSON** (each file is one map) or over the admin API. The data is ©
OpenStreetMap contributors, ODbL 1.0 — the graffiti map keeps its curated
spots, because OSM maps only one mural in Copenhagen. Each demo map opens
centered on its places (the median of its spots, zoom 13) with small pins and
clustering on, so a filled map reads at once.

### In the demo

Demo mode needs no credentials: the seeded maps, spots, zones and routes live in
`localStorage`, and the Map Admin panel moderates them there (creating new map
documents needs the Sanity backend), and "Import GeoJSON" adds shapes to a map
there too. The owner account owns one of their five maps and starts with two
notifications, one of them unread, so the
bell has something to show; the moderator, reviewer, viewer, contributor and
admin accounts share the seeded maps with the ranks listed above.

## Project structure

```
app/            Next.js pages and API routes
components/     React components (map, sidebar, reviews, forms, shape panel, ...)
lib/            data model, localStorage store, API client, auth/theme context,
                geodesy + colour ramps + routing (+ their Vitest suites),
                notifications, dialog focus handling, image downscaling
e2e/            Playwright end-to-end tests of the demo flows
sanity/         Sanity Studio schemas and config
```